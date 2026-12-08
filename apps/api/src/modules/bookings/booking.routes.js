import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import { createBookingRateLimiter } from '../../middleware/rate-limit.js';
import { validate } from '../../middleware/validate.js';
import {
  bookingIdParamsSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  payBookingSchema,
} from './booking.schemas.js';

const uuidSchema = z.string().uuid();

/**
 * Create Express router for /api/bookings.
 * @param {object} deps
 * @param {ReturnType<import('./booking.service.js').createBookingService>} deps.bookingService
 * @param {ReturnType<import('../payments/payment.service.js').createPaymentService>} deps.paymentService
 * @param {import('ioredis').default} [deps.redis]
 * @returns {import('express').Router}
 */
export function createBookingRouter({ bookingService, paymentService, redis }) {
  const router = Router();
  const bookingRateLimiter = redis ? createBookingRateLimiter(redis) : (_req, _res, next) => next();

  router.use(requireAuth);

  router.get('/', validate({ query: listBookingsQuerySchema }), async (req, res, next) => {
    try {
      const result = await bookingService.listMyBookings({
        userId: req.user.id,
        cursor: req.validatedQuery.cursor,
        limit: req.validatedQuery.limit,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validate({ params: bookingIdParamsSchema }), async (req, res, next) => {
    try {
      const booking = await bookingService.getBookingById({
        bookingId: req.params.id,
        userId: req.user.id,
      });
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', validate({ params: bookingIdParamsSchema }), async (req, res, next) => {
    try {
      const booking = await bookingService.cancelBooking({
        bookingId: req.params.id,
        userId: req.user.id,
      });
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    bookingRateLimiter,
    validate({ body: createBookingSchema }),
    async (req, res, next) => {
    try {
      const booking = await bookingService.createBooking({
        userId: req.user.id,
        eventId: req.body.eventId,
        seatIds: req.body.seatIds,
      });
      res.status(201).json(booking);
    } catch (err) {
      next(err);
    }
  });

  router.get('/', validate({ query: listBookingsQuerySchema }), async (req, res, next) => {
    try {
      const result = await bookingService.listMyBookings({
        userId: req.user.id,
        cursor: req.validatedQuery.cursor,
        limit: req.validatedQuery.limit,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', validate({ params: bookingIdParamsSchema }), async (req, res, next) => {
    try {
      const booking = await bookingService.getBookingById({
        bookingId: req.params.id,
        userId: req.user.id,
      });
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', validate({ params: bookingIdParamsSchema }), async (req, res, next) => {
    try {
      const booking = await bookingService.cancelBooking({
        bookingId: req.params.id,
        userId: req.user.id,
      });
      res.status(200).json({ booking });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/:id/pay',
    validate({ params: bookingIdParamsSchema, body: payBookingSchema }),
    async (req, res, next) => {
      try {
        const rawKey = req.get('Idempotency-Key');
        if (!rawKey) {
          throw new AppError('IDEMPOTENCY_KEY_REQUIRED', 400, 'Idempotency-Key header is required');
        }
        const parsedKey = uuidSchema.safeParse(rawKey);
        if (!parsedKey.success) {
          throw new AppError('VALIDATION_ERROR', 400, 'Idempotency-Key must be a valid UUID');
        }

        const result = await paymentService.payBooking({
          bookingId: req.params.id,
          userId: req.user.id,
          idempotencyKey: parsedKey.data,
          simulate: req.body?.simulate,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
