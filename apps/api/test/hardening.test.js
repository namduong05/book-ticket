import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { resetDb } from './helpers.js';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

describe('Hardening & OpenAPI docs', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('includes helmet security headers on responses', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
  });

  it('serves Swagger UI at /docs and OpenAPI spec at /docs/openapi.json', async () => {
    const docsRes = await request(app).get('/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('swagger-ui');

    const specRes = await request(app).get('/docs/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.0.3');
    expect(specRes.body.paths['/api/bookings']).toBeDefined();
    const deleteMovie = specRes.body.paths['/api/admin/movies/{id}'].delete;
    expect(deleteMovie.security).toEqual([{ bearerAuth: [] }]);
    expect(deleteMovie.responses[409].description).toContain('MOVIE_HAS_BOOKINGS');
  });

  it('rate limits POST /api/bookings after 20 requests per minute with Retry-After', async () => {
    const user = await prisma.user.findFirstOrThrow();
    const token = signToken(user);
    const missingShowtimeId = randomUUID();
    const missingSeatId = randomUUID();

    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ showtimeId: missingShowtimeId, seatIds: [missingSeatId] });
      expect(res.status).toBe(404);
    }

    const limitedRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: missingShowtimeId, seatIds: [missingSeatId] });

    expect(limitedRes.status).toBe(429);
    expect(limitedRes.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limitedRes.headers['retry-after'])).toBeGreaterThan(0);
  });
});
