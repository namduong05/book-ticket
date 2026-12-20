import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { fetchTmdbMovie } from './tmdb.js';

const ageRatingSchema = z.enum(['P', 'K', 'T13', 'T16', 'T18']);
const importMovieSchema = z.object({
  tmdbId: z.number().int().positive().max(2147483647),
  ageRating: ageRatingSchema,
});

const createMovieSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  synopsis: z.string().min(1),
  durationMin: z.number().int().positive(),
  genres: z.array(z.string()).min(1),
  ageRating: ageRatingSchema,
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  language: z.string().min(1),
  director: z.string().min(1),
  cast: z.array(z.string()).default([]),
  posterUrl: z.string().min(1),
  backdropUrl: z.string().min(1),
});

const createShowtimeSchema = z.object({
  movieId: z.string().uuid(),
  hallId: z.string().uuid(),
  startsAt: z.string().datetime(),
  audio: z.string().min(1).default('Phụ đề Việt'),
  basePrice: z.number().int().positive(),
});

const idParamsSchema = z.object({ id: z.string().uuid() });

const hideReviewSchema = z.object({
  isHidden: z.boolean().default(true),
});

/**
 * Create minimal admin router (/api/admin).
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 */
export function createAdminRouter({ prisma }) {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.post('/movies/import-tmdb', validate({ body: importMovieSchema }), async (req, res, next) => {
    try {
      const { tmdbId, ageRating } = req.body;
      const data = { ...(await fetchTmdbMovie(tmdbId)), ageRating };
      const movie = await prisma.movie.upsert({
        where: { tmdbId },
        create: { ...data, tmdbId, slug: `tmdb-${tmdbId}` },
        update: data,
      });
      res.json({ movie });
    } catch (err) {
      if (err?.code === 'P2002') {
        return next(new AppError('CONFLICT', 409, 'Mã phim bị trùng. Vui lòng kiểm tra danh mục phim.'));
      }
      return next(err);
    }
  });

  router.post('/movies', validate({ body: createMovieSchema }), async (req, res, next) => {
    try {
      const movie = await prisma.movie.create({
        data: {
          ...req.body,
          releaseDate: new Date(`${req.body.releaseDate}T00:00:00.000Z`),
        },
      });
      res.status(201).json({ movie });
    } catch (err) {
      if (err?.code === 'P2002') {
        return next(new AppError('CONFLICT', 409, 'Movie slug already exists'));
      }
      return next(err);
    }
  });

  router.post('/showtimes', validate({ body: createShowtimeSchema }), async (req, res, next) => {
    try {
      const movie = await prisma.movie.findUnique({
        where: { id: req.body.movieId },
        select: { durationMin: true },
      });
      if (!movie) {
        return next(new AppError('NOT_FOUND', 404, 'Movie not found'));
      }

      const startsAt = new Date(req.body.startsAt);
      const endsAt = new Date(startsAt.getTime() + (movie.durationMin + 15) * 60 * 1000);

      const showtime = await prisma.showtime.create({
        data: {
          movieId: req.body.movieId,
          hallId: req.body.hallId,
          startsAt,
          endsAt,
          audio: req.body.audio,
          basePrice: req.body.basePrice,
          status: 'SCHEDULED',
        },
      });
      return res.status(201).json({ showtime });
    } catch (err) {
      const msg = String(err?.message || '');
      if (err?.code === '23P01' || msg.includes('showtime_no_overlap')) {
        return next(
          new AppError('SHOWTIME_OVERLAP', 409, 'Suất chiếu bị trùng giờ với suất khác trong cùng phòng')
        );
      }
      return next(err);
    }
  });

  router.post(
    '/showtimes/:id/cancel',
    validate({ params: idParamsSchema }),
    async (req, res, next) => {
      try {
        const confirmedCount = await prisma.booking.count({
          where: { showtimeId: req.params.id, status: 'CONFIRMED' },
        });
        if (confirmedCount > 0) {
          return next(
            new AppError(
              'HAS_CONFIRMED_BOOKINGS',
              409,
              'Không thể huỷ suất chiếu đã có vé thanh toán'
            )
          );
        }

        const showtime = await prisma.showtime.update({
          where: { id: req.params.id },
          data: { status: 'CANCELLED' },
        });
        return res.status(200).json({ showtime });
      } catch (err) {
        return next(err);
      }
    }
  );

  router.patch(
    '/reviews/:id/hide',
    validate({ params: idParamsSchema, body: hideReviewSchema }),
    async (req, res, next) => {
      try {
        const review = await prisma.review.update({
          where: { id: req.params.id },
          data: { isHidden: req.body.isHidden },
        });
        res.status(200).json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
