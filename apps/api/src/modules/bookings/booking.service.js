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
  };
}
