import { Worker } from 'bullmq';
import { logger } from '../../lib/logger.js';
import { createBullRedisConnection, EXPIRY_QUEUE_NAME } from './expiry.queue.js';

/**
 * Create booking expiry handlers and BullMQ worker.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {ReturnType<import('./seat-hold.service.js').createSeatHoldService>} deps.seatHoldService
 * @param {{ publishSeatUpdate?: (showtimeId: string, seatIds: string[], status: string) => Promise<void> }} [deps.realtimePublisher]
 */
export function createExpiryHandlers({ prisma, seatHoldService, realtimePublisher = {}, syncMovieViews }) {
  /**
   * Idempotently expire a single PENDING booking if it is past expiresAt.
   * Uses SELECT ... FOR UPDATE to serialize against concurrent payment.
   * @param {string} bookingId
   * @returns {Promise<{ expired: boolean, showtimeId?: string, seatIds?: string[] }>}
   */
  async function expireBooking(bookingId) {
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw`
        SELECT id, status, "showtimeId", "expiresAt"
        FROM "Booking"
        WHERE id = ${bookingId}::uuid
        FOR UPDATE
      `;

      const booking = rows[0];
      if (!booking || booking.status !== 'PENDING') {
        return { expired: false };
      }

      if (booking.expiresAt && new Date(booking.expiresAt) > now) {
        return { expired: false };
      }

      const activeSeats = await tx.bookingSeat.findMany({
        where: { bookingId, isActive: true },
        select: { seatId: true },
      });
      const seatIds = activeSeats.map((s) => s.seatId);

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'EXPIRED' },
      });

      await tx.bookingSeat.updateMany({
        where: { bookingId, isActive: true },
        data: { isActive: false },
      });

      return { expired: true, showtimeId: booking.showtimeId, seatIds };
    });

    if (result.expired && result.seatIds.length > 0) {
      await seatHoldService.releaseSeats(result.showtimeId, result.seatIds, bookingId);
      if (typeof realtimePublisher.publishSeatUpdate === 'function') {
        await realtimePublisher.publishSeatUpdate(result.showtimeId, result.seatIds, 'AVAILABLE');
      }
    }

    return result;
  }

  /**
   * Safety-net sweeper for overdue PENDING bookings whose delayed job was missed.
   * @returns {Promise<number>}
   */
  async function sweepExpiredBookings() {
    const now = new Date();
    const overdue = await prisma.booking.findMany({
      where: {
        status: 'PENDING',
        expiresAt: { lt: now },
      },
      select: { id: true },
      take: 500,
    });

    let count = 0;
    for (const row of overdue) {
      const res = await expireBooking(row.id);
      if (res.expired) count += 1;
    }
    return count;
  }

  /**
   * Start a BullMQ worker processing expire-booking and sweep-expired jobs.
   * @param {import('ioredis').default} [connection]
   */
  function startWorker(connection = createBullRedisConnection()) {
    const worker = new Worker(
      EXPIRY_QUEUE_NAME,
      async (job) => {
        if (job.name === 'expire-booking') {
          await expireBooking(job.data.bookingId);
        } else if (job.name === 'sync-movie-views') {
          await syncMovieViews?.();
        } else if (job.name === 'sweep-expired') {
          const count = await sweepExpiredBookings();
          if (count > 0) {
            logger.info({ count }, 'Swept expired bookings');
          }
        }
      },
      { connection }
    );

    worker.on('failed', (job, err) => {
      logger.error({ jobId: job?.id, name: job?.name, err }, 'Expiry worker job failed');
    });

    return {
      worker,
      connection,
      async close() {
        await worker.close();
        await connection.quit();
      },
    };
  }

  return {
    expireBooking,
    sweepExpiredBookings,
    startWorker,
  };
}
