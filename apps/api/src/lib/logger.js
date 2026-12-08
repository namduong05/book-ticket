import { randomUUID } from 'node:crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.passwordHash'],
    censor: '[REDACTED]',
  },
});

/**
 * Create HTTP request logger middleware with x-request-id propagation.
 * @returns {import('pino-http').HttpLogger}
 */
export function createHttpLogger() {
  return pinoHttp({
    logger,
    genReqId(req, res) {
      const existing = req.headers['x-request-id'];
      const id = typeof existing === 'string' && existing.length > 0 ? existing : randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
  });
}
