import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createBookingSchema } from './booking.schemas.js';

/**
 * Create Express router for /api/bookings.
 * @param {object} deps
 * @param {ReturnType<import('./booking.service.js').createBookingService>} deps.bookingService
 * @returns {import('express').Router}
 */
export function createBookingRouter({ bookingService }) {
  const router = Router();

  router.use(requireAuth);

  router.post('/', validate({ body: createBookingSchema }), async (req, res, next) => {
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

  return router;
}
