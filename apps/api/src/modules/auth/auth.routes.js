import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { createLoginRateLimiter } from '../../middleware/rate-limit.js';
import { validate } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './auth.schemas.js';

const REFRESH_COOKIE_NAME = 'refresh_token';

/**
 * Build cookie options for refresh token.
 * @returns {import('express').CookieOptions}
 */
function refreshCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/api/auth',
    maxAge: env.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

/**
 * Create Express router for /api/auth.
 * @param {object} deps
 * @param {ReturnType<import('./auth.service.js').createAuthService>} deps.authService
 * @param {import('ioredis').default} deps.redis
 * @returns {import('express').Router}
 */
export function createAuthRouter({ authService, redis }) {
  const router = Router();
  const loginRateLimiter = createLoginRateLimiter(redis);

  router.post('/register', validate({ body: registerSchema }), async (req, res, next) => {
    try {
      const user = await authService.register(req.body);
      res.status(201).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/login',
    validate({ body: loginSchema }),
    loginRateLimiter,
    async (req, res, next) => {
      try {
        const { accessToken, refreshToken, user } = await authService.login(req.body);
        res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
        res.status(200).json({ accessToken, user });
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/refresh', async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      const { accessToken, refreshToken, user } = await authService.refresh(rawToken);
      res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
      res.status(200).json({ accessToken, user });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      await authService.logout(rawToken);
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getMe(req.user.id);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
