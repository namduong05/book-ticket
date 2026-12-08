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
