import { z } from 'zod';
import { env } from '../../config/env.js';

export const createBookingSchema = z.object({
  eventId: z.string().uuid(),
  seatIds: z
    .array(z.string().uuid())
    .min(1)
    .max(env.MAX_SEATS_PER_BOOKING)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'seatIds must not contain duplicates',
    }),
});
