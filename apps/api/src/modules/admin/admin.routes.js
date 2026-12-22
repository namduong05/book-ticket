import { Router } from 'express';
import { z } from 'zod';
import { invalidateMovieCache } from '../catalog/movie-cache.js';
import { AppError } from '../../lib/errors.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { fetchTmdbMovie, searchTmdbMovies } from './tmdb.js';
import { getSalesHistory } from './sales-history.js';

const ageRatingSchema = z.enum(['P', 'K', 'T13', 'T16', 'T18']);
const tmdbIdSchema = z.number().int().positive().max(2147483647);
const importMovieSchema = z.object({
  tmdbId: tmdbIdSchema,
  ageRating: ageRatingSchema,
  title: z.string().trim().min(1).max(300).optional(),
  posterUrl: z
    .string()
    .trim()
    .url()
    .refine((url) => /^https?:\/\//i.test(url))
    .optional(),
  durationMin: z.number().int().positive().max(1440).optional(),
  synopsis: z.string().trim().min(1).max(12000).optional(),
  releaseDate: z.string().date().optional(),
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

const showtimeWindowSchema = z.object({
  movieId: z.string().uuid(),
  startsAt: z.string().datetime(),
});

const createShowtimeSchema = showtimeWindowSchema.extend({
  hallId: z.string().uuid(),
  audio: z.string().min(1).default('Phụ đề Việt'),
  basePrice: z.number().int().positive(),
});

async function getShowtimeWindow(prisma, { movieId, startsAt }) {
  const movie = await prisma.movie.findUnique({
    where: { id: movieId },
    select: { durationMin: true },
  });
  if (!movie) throw new AppError('NOT_FOUND', 404, 'Movie not found');

  const start = new Date(startsAt);
  return {
    startsAt: start,
    endsAt: new Date(start.getTime() + (movie.durationMin + 15) * 60_000),
  };
}

const idParamsSchema = z.object({ id: z.string().uuid() });

const hideReviewSchema = z.object({
  isHidden: z.boolean().default(true),
});

/**
 * Create minimal admin router (/api/admin).
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 */
export function createAdminRouter({ prisma, redis }) {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get(
    '/sales-history',
    validate({ query: z.object({ period: z.enum(['day', 'month', 'year']).default('day') }) }),
    async (req, res, next) => {
      try {
        const points = await getSalesHistory(prisma, req.validatedQuery.period);
        res.json({ points });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get('/dashboard', async (_req, res, next) => {
    try {
      const upcoming = { status: 'SCHEDULED', startsAt: { gte: new Date() } };
      const [payments, ticketsSold, upcomingCount, movies, halls, showtimes] = await Promise.all([
        prisma.payment.aggregate({ where: { status: 'SUCCEEDED' }, _sum: { amount: true } }),
        prisma.bookingSeat.count({ where: { isActive: true, booking: { status: 'CONFIRMED' } } }),
        prisma.showtime.count({ where: upcoming }),
        prisma.movie.findMany({
          orderBy: [{ title: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            slug: true,
            title: true,
            tmdbId: true,
            ageRating: true,
            synopsis: true,
            posterUrl: true,
          },
        }),
        prisma.hall.findMany({
          orderBy: [{ cinema: { name: 'asc' } }, { name: 'asc' }],
          select: { id: true, name: true, cinema: { select: { name: true } } },
        }),
        prisma.showtime.findMany({
          where: upcoming,
          orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
          take: 25,
          select: {
            id: true,
            startsAt: true,
            basePrice: true,
            movie: { select: { title: true } },
            hall: { select: { name: true, cinema: { select: { name: true } } } },
          },
        }),
      ]);
      res.json({
        stats: {
          revenue: payments._sum.amount ?? 0,
          ticketsSold,
          upcomingCount,
          movieCount: movies.length,
        },
        movies,
        halls,
        showtimes,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/tmdb/movies',
    validate({ query: z.object({ q: z.string().trim().min(2).max(120) }) }),
    async (req, res, next) => {
      try {
        res.json({ movies: await searchTmdbMovies(req.validatedQuery.q) });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/tmdb/movies/:id',
    validate({ params: z.object({ id: z.coerce.number().pipe(tmdbIdSchema) }) }),
    async (req, res, next) => {
      try {
        const tmdbId = Number(req.params.id);
        res.json({ movie: { ...(await fetchTmdbMovie(tmdbId)), tmdbId } });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post(
    '/movies/import-tmdb',
    validate({ body: importMovieSchema }),
    async (req, res, next) => {
      try {
        const { tmdbId, releaseDate, ...edits } = req.body;
        const { ratingSuggestion: _ratingSuggestion, ...details } = await fetchTmdbMovie(tmdbId);
        const data = {
          ...details,
          ...edits,
          releaseDate: releaseDate ? new Date(`${releaseDate}T00:00:00.000Z`) : details.releaseDate,
        };
        if (
          !data.title ||
          !data.synopsis ||
          !data.posterUrl ||
          !data.releaseDate ||
          !Number.isInteger(data.durationMin) ||
          data.durationMin < 1
        ) {
          throw new AppError(
            'TMDB_INCOMPLETE_MOVIE',
            422,
            'Vui lòng điền đủ thông tin phim trước khi lưu'
          );
        }
        data.backdropUrl ||= data.posterUrl;
        const movie = await prisma.movie.upsert({
          where: { tmdbId },
          create: { ...data, tmdbId, slug: `tmdb-${tmdbId}` },
          update: data,
        });
        await invalidateMovieCache(redis);
      res.json({ movie });
      } catch (err) {
        if (err?.code === 'P2002') {
          return next(
            new AppError('CONFLICT', 409, 'Mã phim bị trùng. Vui lòng kiểm tra danh mục phim.')
          );
        }
        return next(err);
      }
    }
  );

  router.post('/movies', validate({ body: createMovieSchema }), async (req, res, next) => {
    try {
      const movie = await prisma.movie.create({
        data: {
          ...req.body,
          releaseDate: new Date(`${req.body.releaseDate}T00:00:00.000Z`),
        },
      });
      await invalidateMovieCache(redis);
      res.status(201).json({ movie });
    } catch (err) {
      if (err?.code === 'P2002') {
        return next(new AppError('CONFLICT', 409, 'Movie slug already exists'));
      }
      return next(err);
    }
  });

  router.patch(
    '/movies/:id',
    validate({
      params: idParamsSchema,
      body: createMovieSchema
        .pick({
          title: true,
          synopsis: true,
          ageRating: true,
          posterUrl: true,
        })
        .partial(),
    }),
    async (req, res, next) => {
      try {
        const movie = await prisma.movie.update({ where: { id: req.params.id }, data: req.body });
        await invalidateMovieCache(redis);
      res.json({ movie });
      } catch (err) {
        next(err);
      }
    }
  );

  router.delete('/movies/:id', validate({ params: idParamsSchema }), async (req, res, next) => {
    try {
      const { id } = req.params;
      await prisma.$transaction(async (tx) => {
        const [movie] = await tx.$queryRaw`
          SELECT id FROM "Movie" WHERE id = ${id}::uuid FOR UPDATE
        `;
        if (!movie) throw new AppError('NOT_FOUND', 404, 'Không tìm thấy phim');
        await tx.$queryRaw`
          SELECT id FROM "Showtime" WHERE "movieId" = ${id}::uuid ORDER BY id FOR UPDATE
        `;
        const upcoming = await tx.showtime.count({
          where: { movieId: id, status: 'SCHEDULED', startsAt: { gte: new Date() } },
        });
        if (upcoming) {
          throw new AppError('MOVIE_HAS_SHOWTIMES', 409, 'Phim vẫn còn lịch chiếu sắp tới');
        }
        const bookings = await tx.booking.count({ where: { showtime: { movieId: id } } });
        if (bookings) {
          throw new AppError('MOVIE_HAS_BOOKINGS', 409, 'Phim có lịch sử đặt vé nên không thể xóa');
        }
        await tx.movie.delete({ where: { id } });
      });
      await invalidateMovieCache(redis);
      return res.status(204).send();
    } catch (err) {
      return next(err);
    }
  });

  router.get(
    '/reviews',
    validate({ query: z.object({ cursor: z.string().uuid().optional() }) }),
    async (req, res, next) => {
      try {
        const { cursor } = req.validatedQuery;
        const reviews = await prisma.review.findMany({
          take: 26,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
            id: true,
            rating: true,
            content: true,
            isHidden: true,
            movie: { select: { id: true, title: true, slug: true } },
          },
        });
        res.json({
          reviews: reviews.slice(0, 25),
          nextCursor: reviews.length > 25 ? reviews[24].id : null,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/showtimes/availability',
    validate({ query: showtimeWindowSchema }),
    async (req, res, next) => {
      try {
        const { startsAt, endsAt } = await getShowtimeWindow(prisma, req.validatedQuery);
        const conflicts = await prisma.showtime.findMany({
          where: {
            status: 'SCHEDULED',
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
          distinct: ['hallId'],
          select: { hallId: true },
        });
        res.json({ unavailableHallIds: conflicts.map(({ hallId }) => hallId) });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/showtimes', validate({ body: createShowtimeSchema }), async (req, res, next) => {
    try {
      const { startsAt, endsAt } = await getShowtimeWindow(prisma, req.body);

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
      await invalidateMovieCache(redis);
      return res.status(201).json({ showtime });
    } catch (err) {
      const msg = String(err?.message || '');
      if (err?.code === '23P01' || msg.includes('showtime_no_overlap')) {
        return next(
          new AppError(
            'SHOWTIME_OVERLAP',
            409,
            'Suất chiếu bị trùng giờ với suất khác trong cùng phòng'
          )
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
        const showtime = await prisma.$transaction(async (tx) => {
          const [showtime] = await tx.$queryRaw`
            SELECT id FROM "Showtime" WHERE id = ${req.params.id}::uuid FOR UPDATE
          `;
          if (!showtime) throw new AppError('NOT_FOUND', 404, 'Không tìm thấy suất chiếu');
          const confirmedCount = await tx.booking.count({
            where: { showtimeId: showtime.id, status: 'CONFIRMED' },
          });
          if (confirmedCount > 0) {
            throw new AppError(
              'HAS_CONFIRMED_BOOKINGS',
              409,
              'Không thể huỷ suất chiếu đã có vé thanh toán'
            );
          }

          return tx.showtime.update({ where: { id: showtime.id }, data: { status: 'CANCELLED' } });
        });
        await invalidateMovieCache(redis);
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
        await invalidateMovieCache(redis);
        res.status(200).json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
