import { z } from 'zod';

function stripControlChars(str) {
  // eslint-disable-next-line no-control-regex
  return str.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().max(100))
    .optional(),
  content: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(10).max(2000)),
});

export const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    title: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().max(100))
      .optional(),
    content: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().min(10).max(2000))
      .optional(),
  })
  .refine((data) => data.rating !== undefined || data.title !== undefined || data.content !== undefined, {
    message: 'At least one field must be provided',
  });

export const listReviewsQuerySchema = z.object({
  sort: z.enum(['newest', 'highest']).default('newest'),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
