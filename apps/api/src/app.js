import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createDocsRouter } from './docs/openapi.js';
import { createHttpLogger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createBookingRouter } from './modules/bookings/booking.routes.js';
import { createBookingService } from './modules/bookings/booking.service.js';
import { createSeatHoldService } from './modules/bookings/seat-hold.service.js';
import { createCatalogRouters } from './modules/catalog/catalog.routes.js';
import { createCatalogService } from './modules/catalog/catalog.service.js';
import { createPaymentService } from './modules/payments/payment.service.js';
import { createReviewRouters } from './modules/reviews/review.routes.js';
import { createReviewService } from './modules/reviews/review.service.js';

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
export function createApp({ prisma, redis, expiryQueue = {}, realtimePublisher = {} }) {
  const app = express();

  app.use(createHttpLogger());
  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.use('/docs', createDocsRouter());

  const authService = createAuthService({ prisma, redis });
  app.use('/api/auth', createAuthRouter({ authService, redis }));

  const catalogService = createCatalogService({ prisma, redis });
  const { citiesRouter, cinemasRouter, moviesRouter, showtimesRouter } = createCatalogRouters({
    catalogService,
  });
  app.use('/api/cities', citiesRouter);
  app.use('/api/cinemas', cinemasRouter);
  app.use('/api/movies', moviesRouter);
  app.use('/api/showtimes', showtimesRouter);

  const reviewService = createReviewService({ prisma });
  const { movieReviewsRouter, featuredReviewsRouter } = createReviewRouters({
    reviewService,
    redis,
  });
  app.use('/api/movies/:slug/reviews', movieReviewsRouter);
  app.use('/api/reviews', featuredReviewsRouter);
  app.use('/api/admin', createAdminRouter({ prisma, redis }));

  const seatHoldService = createSeatHoldService({ redis });
  const bookingService = createBookingService({
    prisma,
    seatHoldService,
    expiryQueue,
    realtimePublisher,
  });
  const paymentService = createPaymentService({
    prisma,
    seatHoldService,
    realtimePublisher,
  });
  app.use('/api/bookings', createBookingRouter({ bookingService, paymentService, redis }));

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
