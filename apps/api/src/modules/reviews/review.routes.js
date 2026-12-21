import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.js';
import { createReviewRateLimiter } from '../../middleware/rate-limit.js';
import { invalidateMovieCache } from '../catalog/movie-cache.js';
import { validate } from '../../middleware/validate.js';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  updateReviewSchema,
} from './review.schemas.js';

const slugParamsSchema = z.object({ slug: z.string().min(1) });

/**
 * Create Express routers for movie reviews and featured reviews.
 * @param {object} deps
 * @param {ReturnType<import('./review.service.js').createReviewService>} deps.reviewService
 * @param {import('ioredis').default} deps.redis
 */
export function createReviewRouters({ reviewService, redis }) {
  const movieReviewsRouter = Router({ mergeParams: true });
  const reviewRateLimiter = createReviewRateLimiter(redis);

  movieReviewsRouter.get(
    '/',
    validate({ params: slugParamsSchema, query: listReviewsQuerySchema }),
    async (req, res, next) => {
      try {
        const result = await reviewService.listMovieReviews({
          movieSlug: req.params.slug,
          sort: req.validatedQuery.sort,
          cursor: req.validatedQuery.cursor,
          limit: req.validatedQuery.limit,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  movieReviewsRouter.get(
    '/eligibility',
    requireAuth,
    validate({ params: slugParamsSchema }),
    async (req, res, next) => {
      try {
        const result = await reviewService.checkEligibility({
          userId: req.user.id,
          movieSlug: req.params.slug,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  movieReviewsRouter.post(
    '/',
    requireAuth,
    reviewRateLimiter,
    validate({ params: slugParamsSchema, body: createReviewSchema }),
    async (req, res, next) => {
      try {
        const review = await reviewService.createReview({
          userId: req.user.id,
          movieSlug: req.params.slug,
          rating: req.body.rating,
          title: req.body.title,
          content: req.body.content,
        });
        await invalidateMovieCache(redis);
        res.status(201).json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  movieReviewsRouter.patch(
    '/me',
    requireAuth,
    validate({ params: slugParamsSchema, body: updateReviewSchema }),
    async (req, res, next) => {
      try {
        const review = await reviewService.updateMyReview({
          userId: req.user.id,
          movieSlug: req.params.slug,
          rating: req.body.rating,
          title: req.body.title,
          content: req.body.content,
        });
        await invalidateMovieCache(redis);
        res.status(200).json({ review });
      } catch (err) {
        next(err);
      }
    }
  );

  movieReviewsRouter.delete(
    '/me',
    requireAuth,
    validate({ params: slugParamsSchema }),
    async (req, res, next) => {
      try {
        await reviewService.deleteMyReview({
          userId: req.user.id,
          movieSlug: req.params.slug,
        });
        await invalidateMovieCache(redis);
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    }
  );

  const featuredReviewsRouter = Router();
  featuredReviewsRouter.get('/featured', async (_req, res, next) => {
    try {
      const reviews = await reviewService.getFeaturedReviews();
      res.status(200).json({ reviews });
    } catch (err) {
      next(err);
    }
  });

  return { movieReviewsRouter, featuredReviewsRouter };
}
