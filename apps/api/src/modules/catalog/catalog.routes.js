import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

const slugParamsSchema = z.object({ slug: z.string().min(1) });
const idParamsSchema = z.object({ id: z.string().uuid() });
const trendingQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
const dateQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  city: z.string().min(1).optional(),
});
const moviesQuerySchema = z.object({
  status: z.enum(['now_showing', 'coming_soon']).optional(),
  genre: z.string().min(1).optional(),
  q: z.string().optional(),
  sort: z.enum(['popular', 'rating', 'newest']).default('newest'),
  city: z.string().min(1).optional(),
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

/**
 * Create catalog routers for cities, cinemas, movies, and showtimes.
 * @param {object} deps
 * @param {ReturnType<import('./catalog.service.js').createCatalogService>} deps.catalogService
 */
export function createCatalogRouters({ catalogService }) {
  const citiesRouter = Router();
  citiesRouter.get('/', async (_req, res, next) => {
    try {
      const cities = await catalogService.listCities();
      res.status(200).json({ cities });
    } catch (err) {
      next(err);
    }
  });

  const cinemasRouter = Router();
  cinemasRouter.get('/', async (req, res, next) => {
    try {
      const city = typeof req.query.city === 'string' ? req.query.city : undefined;
      const cinemas = await catalogService.listCinemas({ city });
      res.status(200).json({ cinemas });
    } catch (err) {
      next(err);
    }
  });
  cinemasRouter.get(
    '/:slug',
    validate({ params: slugParamsSchema, query: dateQuerySchema }),
    async (req, res, next) => {
      try {
        const data = await catalogService.getCinemaBySlug(req.params.slug, {
          date: req.validatedQuery.date,
        });
        res.status(200).json(data);
      } catch (err) {
        next(err);
      }
    }
  );

  const moviesRouter = Router();
  moviesRouter.get('/', validate({ query: moviesQuerySchema }), async (req, res, next) => {
    try {
      const result = await catalogService.listMovies(req.validatedQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });
  moviesRouter.get('/featured', async (_req, res, next) => {
    try {
      const movies = await catalogService.getFeaturedMovies();
      res.status(200).json({ movies });
    } catch (err) {
      next(err);
    }
  });
  moviesRouter.get(
    '/trending',
    validate({ query: trendingQuerySchema }),
    async (req, res, next) => {
      try {
        const movies = await catalogService.getTrendingMovies({ limit: req.validatedQuery.limit });
        res.status(200).json({ movies });
      } catch (err) {
        next(err);
      }
    }
  );
  moviesRouter.get(
    '/:slug',
    validate({ params: slugParamsSchema }),
    (req, res, next) => {
      if (!req.headers.authorization) return next();
      return requireAuth(req, res, () => next());
    },
    async (req, res, next) => {
      try {
        const movie = await catalogService.getMovieBySlug(req.params.slug);
        const viewerId = req.user?.id || req.ip || 'anonymous';
        await catalogService.recordMovieView(movie.id, viewerId);
        res.status(200).json({ movie });
      } catch (err) {
        next(err);
      }
    }
  );
  moviesRouter.get(
    '/:slug/showtimes',
    validate({ params: slugParamsSchema, query: dateQuerySchema }),
    async (req, res, next) => {
      try {
        const showtimes = await catalogService.getMovieShowtimes(
          req.params.slug,
          req.validatedQuery
        );
        res.status(200).json({ showtimes });
      } catch (err) {
        next(err);
      }
    }
  );

  const showtimesRouter = Router();
  showtimesRouter.get('/:id', validate({ params: idParamsSchema }), async (req, res, next) => {
    try {
      const showtime = await catalogService.getShowtimeById(req.params.id);
      res.status(200).json({ showtime });
    } catch (err) {
      next(err);
    }
  });
  showtimesRouter.get(
    '/:id/seats',
    validate({ params: idParamsSchema }),
    async (req, res, next) => {
      try {
        const seats = await catalogService.getShowtimeSeats(req.params.id);
        res.status(200).json({ seats });
      } catch (err) {
        next(err);
      }
    }
  );

  return { citiesRouter, cinemasRouter, moviesRouter, showtimesRouter };
}
