import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

/**
 * Verify Bearer JWT access token and attach req.user.
 * @param {import('express').Request} req
 * @param {import('express').Response} _res
 * @param {import('express').NextFunction} next
 */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError('UNAUTHORIZED', 401, 'Missing or invalid authorization header'));
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (typeof payload !== 'object' || !payload.sub) {
      return next(new AppError('UNAUTHORIZED', 401, 'Invalid access token'));
    }
    req.user = {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role || 'USER',
    };
    return next();
  } catch {
    return next(new AppError('UNAUTHORIZED', 401, 'Invalid or expired access token'));
  }
}

/**
 * Require authenticated user to have a specific role.
 * @param {string} role
 * @returns {import('express').RequestHandler}
 */
export function requireRole(role) {
  return (req, _res, next) => {
    if (!req.user || req.user.role !== role) {
      return next(new AppError('FORBIDDEN', 403, 'Insufficient permissions'));
    }
    return next();
  };
}
