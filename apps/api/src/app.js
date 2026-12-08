import express from 'express';
import { createHttpLogger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';

/**
 * Run a promise with a hard timeout.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @returns {Promise<T>}
 */
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Health check timeout')), ms);
    }),
  ]);
}

/**
 * Create the Express application with injected dependencies.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {import('ioredis').default} deps.redis
 * @returns {import('express').Express}
 */
export function createApp({ prisma, redis }) {
  const app = express();

  app.use(createHttpLogger());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', async (_req, res) => {
    let postgresStatus = 'down';
    let redisStatus = 'down';

    try {
      await withTimeout(prisma.$queryRaw`SELECT 1`, 1000);
      postgresStatus = 'up';
    } catch {
      postgresStatus = 'down';
    }

    try {
      const pong = await withTimeout(redis.ping(), 1000);
      if (pong === 'PONG') {
        redisStatus = 'up';
      }
    } catch {
      redisStatus = 'down';
    }

    const ok = postgresStatus === 'up' && redisStatus === 'up';
    return res.status(ok ? 200 : 503).json({
      status: ok ? 'ok' : 'degraded',
      postgres: postgresStatus,
      redis: redisStatus,
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
