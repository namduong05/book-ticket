import { createCatalogService } from './modules/catalog/catalog.service.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { createExpiryQueue } from './modules/bookings/expiry.queue.js';
import { createExpiryHandlers } from './modules/bookings/expiry.worker.js';
import { createSeatHoldService } from './modules/bookings/seat-hold.service.js';
import { createRealtimePublisher } from './modules/realtime/publisher.js';

const seatHoldService = createSeatHoldService({ redis });
const expiryQueue = createExpiryQueue();
const realtimePublisher = createRealtimePublisher({ redis });
const { syncDailyMovieViews } = createCatalogService({ prisma, redis });
const handlers = createExpiryHandlers({
  prisma, seatHoldService, realtimePublisher,
  async syncMovieViews() {
    await syncDailyMovieViews();
    await syncDailyMovieViews(new Date(Date.now() - 24 * 60 * 60_000));
  },
});

await expiryQueue.scheduleSweeper();
await expiryQueue.scheduleMovieViewsSync();
const workerHandle = handlers.startWorker();

logger.info('Booking expiry worker started');

/**
 * Gracefully shut down worker, queue, Redis, and Prisma.
 * @param {string} signal
 */
async function shutdown(signal) {
  logger.info({ signal }, 'Worker shutting down gracefully');
  await workerHandle.close();
  await expiryQueue.close();
  await redis.quit();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
