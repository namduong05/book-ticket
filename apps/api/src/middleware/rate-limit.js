import { AppError } from '../lib/errors.js';

const LOGIN_WINDOW_SECONDS = 15 * 60;
const LOGIN_MAX_ATTEMPTS = 10;

/**
 * Create a simple Redis-backed rate limiter for login attempts (IP + email).
 * @param {import('ioredis').default} redis
 * @returns {import('express').RequestHandler}
 */
export function createLoginRateLimiter(redis) {
  return async (req, _res, next) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : 'unknown';
      const ip = req.ip || 'unknown';
      const key = `ratelimit:login:${ip}:${email}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, LOGIN_WINDOW_SECONDS);
      }

      if (count > LOGIN_MAX_ATTEMPTS) {
        return next(
          new AppError('RATE_LIMITED', 429, 'Too many login attempts, please try again later')
        );
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

const BOOKING_WINDOW_SECONDS = 60;
const BOOKING_MAX_ATTEMPTS = 20;

/**
 * Create a Redis-backed rate limiter for POST /api/bookings per authenticated user.
 * @param {import('ioredis').default} redis
 * @returns {import('express').RequestHandler}
 */
export function createBookingRateLimiter(redis) {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id || req.ip || 'unknown';
      const key = `ratelimit:booking:${userId}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, BOOKING_WINDOW_SECONDS);
      }

      if (count > BOOKING_MAX_ATTEMPTS) {
        const ttl = await redis.ttl(key);
        res.setHeader('Retry-After', String(ttl > 0 ? ttl : BOOKING_WINDOW_SECONDS));
        return next(
          new AppError('RATE_LIMITED', 429, 'Too many booking requests, please slow down')
        );
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

const REVIEW_WINDOW_SECONDS = 60 * 60;
const REVIEW_MAX_ATTEMPTS = 5;

/**
 * Create a Redis-backed rate limiter for POST /api/movies/:slug/reviews (5/hour/user).
 * @param {import('ioredis').default} redis
 * @returns {import('express').RequestHandler}
 */
export function createReviewRateLimiter(redis) {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id || req.ip || 'unknown';
      const key = `ratelimit:review:${userId}`;

      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, REVIEW_WINDOW_SECONDS);
      }

      if (count > REVIEW_MAX_ATTEMPTS) {
        const ttl = await redis.ttl(key);
        res.setHeader('Retry-After', String(ttl > 0 ? ttl : REVIEW_WINDOW_SECONDS));
        return next(
          new AppError('RATE_LIMITED', 429, 'Bạn đã gửi quá nhiều đánh giá, vui lòng thử lại sau')
        );
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
