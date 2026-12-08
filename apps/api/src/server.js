import { createServer } from 'node:http';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { createApp } from './app.js';
import { createExpiryQueue } from './modules/bookings/expiry.queue.js';

const expiryQueue = createExpiryQueue();
const app = createApp({ prisma, redis, expiryQueue });
const server = createServer(app);

server.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'API server listening');
});

/**
 * Gracefully shut down HTTP server, Redis, and Prisma connections.
 * @param {string} signal
 */
async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down gracefully');
  server.close(async () => {
    try {
      await expiryQueue.close();
    } catch (err) {
      logger.error({ err }, 'Error closing expiry queue');
    }
    try {
      await redis.quit();
    } catch (err) {
      logger.error({ err }, 'Error closing Redis');
    }
    try {
      await prisma.$disconnect();
    } catch (err) {
      logger.error({ err }, 'Error closing Prisma');
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
