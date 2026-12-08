import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';

const eventIdParamsSchema = z.object({
  eventId: z.string().uuid(),
});

/**
 * Create Express router for /api/events.
 * @param {object} deps
 * @param {ReturnType<import('./events.service.js').createEventsService>} deps.eventsService
 * @returns {import('express').Router}
 */
export function createEventsRouter({ eventsService }) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const events = await eventsService.listEvents();
      res.status(200).json({ events });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:eventId', validate({ params: eventIdParamsSchema }), async (req, res, next) => {
    try {
      const event = await eventsService.getEventById(req.params.eventId);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/:eventId/seats',
    validate({ params: eventIdParamsSchema }),
    async (req, res, next) => {
      try {
        const seats = await eventsService.getEventSeats(req.params.eventId);
        res.status(200).json({ seats });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
