import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';

/**
 * Create BookingService with injected dependencies.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {ReturnType<import('./seat-hold.service.js').createSeatHoldService>} deps.seatHoldService
 * @param {{ enqueueExpiry?: (bookingId: string, delayMs: number) => Promise<void> }} [deps.expiryQueue]
 * @param {{ publishSeatUpdate?: (eventId: string, seatIds: string[], status: string) => Promise<void> }} [deps.realtimePublisher]
 */
export function createBookingService({
  prisma,
  seatHoldService,
  expiryQueue = {},
  realtimePublisher = {},
}) {
  return {
    /**
     * Create a PENDING booking: hold seats in Redis, then persist in Postgres with partial unique guard.
     * @param {{ userId: string, eventId: string, seatIds: string[] }} input
     */
    async createBooking({ userId, eventId, seatIds }) {
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: { id: true },
      });
      if (!event) {
        throw new AppError('NOT_FOUND', 404, 'Event not found');
      }

      const seats = await prisma.seat.findMany({
        where: {
          id: { in: seatIds },
          eventId,
        },
        select: {
          id: true,
          label: true,
          row: true,
          number: true,
          price: true,
        },
      });

      if (seats.length !== seatIds.length) {
        throw new AppError(
          'VALIDATION_ERROR',
          400,
          'One or more seats do not belong to this event'
        );
      }

      const bookingId = randomUUID();
      const ttlSeconds = env.HOLD_TTL_SECONDS;

      let held = false;
      try {
        held = await seatHoldService.holdSeats(eventId, seatIds, bookingId, ttlSeconds);
      } catch {
        throw new AppError('SERVICE_UNAVAILABLE', 503, 'Seat hold service unavailable');
      }

      if (!held) {
        throw new AppError('SEAT_UNAVAILABLE', 409, 'One or more selected seats are unavailable');
      }

      const now = new Date();
      const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
      const totalAmount = seats.reduce((sum, s) => sum + s.price, 0);

      let booking;
      try {
        booking = await prisma.$transaction(async (tx) => {
          // Lazy expiration: expire any overdue PENDING bookings holding these seats
          const overdueBookings = await tx.booking.findMany({
            where: {
              status: 'PENDING',
              expiresAt: { lt: now },
              bookingSeats: {
                some: {
                  seatId: { in: seatIds },
                  isActive: true,
                },
              },
            },
            select: { id: true },
          });

          if (overdueBookings.length > 0) {
            const overdueIds = overdueBookings.map((b) => b.id);
            await tx.booking.updateMany({
              where: { id: { in: overdueIds }, status: 'PENDING' },
              data: { status: 'EXPIRED' },
            });
            await tx.bookingSeat.updateMany({
              where: { bookingId: { in: overdueIds }, isActive: true },
              data: { isActive: false },
            });
          }

          return tx.booking.create({
            data: {
              id: bookingId,
              userId,
              eventId,
              status: 'PENDING',
              totalAmount,
              expiresAt,
              bookingSeats: {
                create: seatIds.map((seatId) => ({
                  seatId,
                  isActive: true,
                })),
              },
            },
            select: {
              id: true,
              status: true,
              expiresAt: true,
              totalAmount: true,
            },
          });
        });
      } catch (err) {
        await seatHoldService.releaseSeats(eventId, seatIds, bookingId).catch(() => {});
        if (err?.code === 'P2002' || err?.meta?.code === '23505') {
          throw new AppError('SEAT_UNAVAILABLE', 409, 'One or more selected seats are unavailable');
        }
        throw err;
      }

      if (typeof expiryQueue.enqueueExpiry === 'function') {
        await expiryQueue.enqueueExpiry(booking.id, (ttlSeconds + 1) * 1000);
      }
      if (typeof realtimePublisher.publishSeatUpdate === 'function') {
        await realtimePublisher.publishSeatUpdate(eventId, seatIds, 'HELD');
      }

      return {
        id: booking.id,
        status: booking.status,
        expiresAt: booking.expiresAt,
        totalAmount: booking.totalAmount,
        seats,
      };
    },

    /**
     * Cancel a PENDING booking owned by userId, release Redis holds, and deactivate BookingSeat rows.
     * @param {{ bookingId: string, userId: string }} input
     */
    async cancelBooking({ bookingId, userId }) {
      const txResult = await prisma.$transaction(async (tx) => {
        const rows = await tx.$queryRaw`
          SELECT id, "userId", "eventId", status
          FROM "Booking"
          WHERE id = ${bookingId}::uuid
          FOR UPDATE
        `;

        const booking = rows[0];
        if (!booking) {
          throw new AppError('NOT_FOUND', 404, 'Booking not found');
        }
        if (booking.userId !== userId) {
          throw new AppError('FORBIDDEN', 403, 'You do not own this booking');
        }
        if (booking.status !== 'PENDING') {
          throw new AppError('BOOKING_NOT_PENDING', 409, `Cannot cancel booking in ${booking.status} status`);
        }

        const activeSeats = await tx.bookingSeat.findMany({
          where: { bookingId, isActive: true },
          select: { seatId: true },
        });

        const updated = await tx.booking.update({
          where: { id: bookingId },
          data: { status: 'CANCELLED' },
          select: {
            id: true,
            status: true,
            totalAmount: true,
            expiresAt: true,
          },
        });

        await tx.bookingSeat.updateMany({
          where: { bookingId, isActive: true },
          data: { isActive: false },
        });

        return {
          booking: updated,
          eventId: booking.eventId,
          seatIds: activeSeats.map((s) => s.seatId),
        };
      });

      if (txResult.seatIds.length > 0) {
        await seatHoldService.releaseSeats(txResult.eventId, txResult.seatIds, bookingId);
        await realtimePublisher.publishSeatUpdate?.(
          txResult.eventId,
          txResult.seatIds,
          'AVAILABLE'
        );
      }

      return txResult.booking;
    },

    /**
     * List bookings for a user using keyset cursor pagination (createdAt DESC, id DESC).
     * @param {{ userId: string, cursor?: string, limit?: number }} input
     */
    async listMyBookings({ userId, cursor, limit = 10 }) {
      let cursorFilter = {};
      if (cursor) {
        const sepIdx = cursor.indexOf('_');
        if (sepIdx === -1) {
          throw new AppError('VALIDATION_ERROR', 400, 'Invalid cursor format');
        }
        const cursorDate = new Date(cursor.slice(0, sepIdx));
        const cursorId = cursor.slice(sepIdx + 1);
        if (Number.isNaN(cursorDate.getTime()) || !cursorId) {
          throw new AppError('VALIDATION_ERROR', 400, 'Invalid cursor format');
        }
        cursorFilter = {
          OR: [
            { createdAt: { lt: cursorDate } },
            { createdAt: cursorDate, id: { lt: cursorId } },
          ],
        };
      }

      const rows = await prisma.booking.findMany({
        where: {
          userId,
          ...cursorFilter,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: {
          id: true,
          status: true,
          totalAmount: true,
          expiresAt: true,
          createdAt: true,
          event: {
            select: { id: true, name: true, venue: true, startsAt: true },
          },
          bookingSeats: {
            select: {
              seat: {
                select: { id: true, label: true, row: true, number: true, price: true },
              },
            },
          },
        },
      });

      const hasMore = rows.length > limit;
      const items = (hasMore ? rows.slice(0, limit) : rows).map((b) => ({
        id: b.id,
        status: b.status,
        totalAmount: b.totalAmount,
        expiresAt: b.expiresAt,
        createdAt: b.createdAt,
        event: b.event,
        seats: b.bookingSeats.map((bs) => bs.seat),
      }));

      const last = items[items.length - 1];
      const nextCursor = hasMore && last ? `${last.createdAt.toISOString()}_${last.id}` : null;

      return { items, nextCursor };
    },

    /**
     * Get a single booking by ID (owner only).
     * @param {{ bookingId: string, userId: string }} input
     */
    async getBookingById({ bookingId, userId }) {
      const booking = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          userId: true,
          status: true,
          totalAmount: true,
          expiresAt: true,
          createdAt: true,
          event: {
            select: { id: true, name: true, venue: true, startsAt: true },
          },
          bookingSeats: {
            select: {
              seat: {
                select: { id: true, label: true, row: true, number: true, price: true },
              },
            },
          },
        },
      });

      if (!booking) {
        throw new AppError('NOT_FOUND', 404, 'Booking not found');
      }
      if (booking.userId !== userId) {
        throw new AppError('FORBIDDEN', 403, 'You do not own this booking');
      }

      return {
        id: booking.id,
        status: booking.status,
        totalAmount: booking.totalAmount,
        expiresAt: booking.expiresAt,
        createdAt: booking.createdAt,
        event: booking.event,
        seats: booking.bookingSeats.map((bs) => bs.seat),
      };
    },
  };
}
