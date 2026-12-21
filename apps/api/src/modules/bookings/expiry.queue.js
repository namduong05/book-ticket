import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { env } from '../../config/env.js';

export const EXPIRY_QUEUE_NAME = 'booking-expiry';

/**
 * Create a dedicated Redis connection for BullMQ (maxRetriesPerRequest: null).
 * @param {string} [redisUrl]
 * @returns {import('ioredis').default}
 */
export function createBullRedisConnection(redisUrl = env.REDIS_URL) {
  return new Redis(redisUrl, { maxRetriesPerRequest: null });
}

/**
 * Create BullMQ expiry queue wrapper.
 * @param {object} [opts]
 * @param {import('ioredis').default} [opts.connection]
 */
export function createExpiryQueue({ connection = createBullRedisConnection() } = {}) {
  const queue = new Queue(EXPIRY_QUEUE_NAME, { connection });

  return {
    queue,
    connection,

    /**
     * Enqueue a delayed job to expire a booking after its hold TTL.
     * @param {string} bookingId
     * @param {number} delayMs
     */
    async enqueueExpiry(bookingId, delayMs) {
      await queue.add(
        'expire-booking',
        { bookingId },
        {
          delay: delayMs,
          jobId: bookingId,
          removeOnComplete: true,
          removeOnFail: 100,
        }
      );
    },

    /**
     * Register repeatable sweeper job running every 60 seconds.
     */
    async scheduleSweeper() {
      await queue.upsertJobScheduler(
        'sweep-expired-bookings',
        { every: 60_000 },
        { name: 'sweep-expired', data: {} }
      );
    },

    /**
     * Close queue and its Redis connection.
     */
    async scheduleMovieViewsSync() {
      await queue.upsertJobScheduler(
        'sync-movie-views',
        { every: 10 * 60_000 },
        { name: 'sync-movie-views', data: {} }
      );
    },

    async close() {
      await queue.close();
      await connection.quit();
    },
  };
}
