import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { seatPrice } from './pricing.js';

const bookingDetails = {
  id: true,
  userId: true,
  status: true,
  totalAmount: true,
  expiresAt: true,
  createdAt: true,
  showtime: {
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      movie: { select: { id: true, slug: true, title: true, posterUrl: true } },
      hall: {
        select: { id: true, name: true, format: true, cinema: { select: { name: true } } },
      },
    },
  },
  bookingSeats: {
    select: {
      price: true,
      seat: { select: { id: true, label: true, row: true, number: true, type: true } },
    },
  },
};

function serializeBooking({ userId: _userId, bookingSeats, ...booking }) {
  return { ...booking, seats: bookingSeats.map(({ price, seat }) => ({ ...seat, price })) };
}

/**
 * Create BookingService with injected dependencies.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {ReturnType<import('./seat-hold.service.js').createSeatHoldService>} deps.seatHoldService
 * @param {{ enqueueExpiry?: (bookingId: string, delayMs: number) => Promise<void> }} [deps.expiryQueue]
 * @param {{ publishSeatUpdate?: (showtimeId: string, seatIds: string[], status: string) => Promise<void> }} [deps.realtimePublisher]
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
     * @param {{ userId: string, showtimeId: string, seatIds: string[] }} input
     */
    async createBooking({ userId, showtimeId, seatIds }) {
      const showtime = await prisma.showtime.findUnique({
        where: { id: showtimeId },
        select: { hallId: true, basePrice: true, startsAt: true, status: true },
      });
      if (!showtime) {
        throw new AppError('NOT_FOUND', 404, 'Không tìm thấy suất chiếu');
      }

      const closeMs = env.BOOKING_CLOSE_MINUTES * 60_000;
      if (showtime.status !== 'SCHEDULED' || showtime.startsAt.getTime() - Date.now() < closeMs) {
        throw new AppError('BOOKING_CLOSED', 409, 'Suất chiếu đã đóng đặt vé');
      }

      const hallSeats = await prisma.seat.findMany({
        where: {
          id: { in: seatIds },
          hallId: showtime.hallId,
        },
        select: {
          id: true,
          label: true,
          row: true,
          number: true,
          type: true,
        },
      });

      if (hallSeats.length !== seatIds.length) {
        throw new AppError(
          'SEAT_NOT_IN_HALL',
          400,
          'Ghế đã chọn không thuộc phòng chiếu này'
        );
      }

      const seats = hallSeats.map((seat) => ({ ...seat, price: seatPrice(showtime.basePrice, seat.type) }));
      const bookingId = randomUUID();
      const ttlSeconds = env.HOLD_TTL_SECONDS;

      let held = false;
      try {
        held = await seatHoldService.holdSeats(showtimeId, seatIds, bookingId, ttlSeconds);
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
          const [scheduled] = await tx.$queryRaw`
            SELECT status FROM "Showtime" WHERE id = ${showtimeId}::uuid FOR SHARE
          `;
          if (scheduled?.status !== 'SCHEDULED') {
            throw new AppError('BOOKING_CLOSED', 409, 'Suất chiếu đã đóng đặt vé');
          }

          // Lazy expiration: expire any overdue PENDING bookings holding these seats
          const overdueBookings = await tx.booking.findMany({
            where: {
              status: 'PENDING',
              expiresAt: { lte: now },
              showtimeId,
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
              where: { bookingId: { in: overdueIds }, isActive: true, booking: { status: 'EXPIRED' } },
              data: { isActive: false },
            });
          }

          return tx.booking.create({
            data: {
              id: bookingId,
              userId,
              showtimeId,
              status: 'PENDING',
              totalAmount,
              expiresAt,
              bookingSeats: {
                create: seats.map(({ id, price }) => ({
                  seatId: id,
                  showtimeId,
                  price,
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
        await seatHoldService.releaseSeats(showtimeId, seatIds, bookingId).catch(() => {});
        if (err?.code === 'P2002' || err?.meta?.code === '23505') {
          throw new AppError('SEAT_UNAVAILABLE', 409, 'One or more selected seats are unavailable');
        }
        throw err;
      }

      if (typeof expiryQueue.enqueueExpiry === 'function') {
        await expiryQueue.enqueueExpiry(booking.id, (ttlSeconds + 1) * 1000);
      }
      if (typeof realtimePublisher.publishSeatUpdate === 'function') {
        await realtimePublisher.publishSeatUpdate(showtimeId, seatIds, 'HELD');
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
          SELECT id, "userId", "showtimeId", status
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
          showtimeId: booking.showtimeId,
          seatIds: activeSeats.map((s) => s.seatId),
        };
      });

      if (txResult.seatIds.length > 0) {
        await seatHoldService.releaseSeats(txResult.showtimeId, txResult.seatIds, bookingId);
        await realtimePublisher.publishSeatUpdate?.(
          txResult.showtimeId,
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
    async listMyBookings({ userId, scope, cursor, limit = 10 }) {
      const now = new Date();
      const scopeFilter = scope
        ? { showtime: { endsAt: scope === 'past' ? { lt: now } : { gte: now } } }
        : {};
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
          ...scopeFilter,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit + 1,
        select: bookingDetails,
      });

      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const watchedMovieIds = page
        .filter((b) => b.status === 'CONFIRMED' && b.showtime.endsAt < now)
        .map((b) => b.showtime.movie.id);
      const reviews = watchedMovieIds.length
        ? await prisma.review.findMany({
            where: { userId, movieId: { in: watchedMovieIds } },
            select: { movieId: true },
          })
        : [];
      const reviewedIds = new Set(reviews.map(({ movieId }) => movieId));
      const items = page.map((booking) => {
        const watched = booking.status === 'CONFIRMED' && booking.showtime.endsAt < now;
        const alreadyReviewed = watched && reviewedIds.has(booking.showtime.movie.id);
        return { ...serializeBooking(booking), alreadyReviewed, reviewable: watched && !alreadyReviewed };
      });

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
        select: bookingDetails,
      });

      if (!booking) {
        throw new AppError('NOT_FOUND', 404, 'Booking not found');
      }
      if (booking.userId !== userId) {
        throw new AppError('FORBIDDEN', 403, 'You do not own this booking');
      }

      return serializeBooking(booking);
    },
  };
}
