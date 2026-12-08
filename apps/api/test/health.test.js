import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { parseEnv } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';

describe('API skeleton', () => {
  const app = createApp({ prisma, redis });

  it('GET /health returns 200 when Postgres and Redis are up', async () => {
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      status: 'ok',
      postgres: 'up',
      redis: 'up',
    });
  });

  it('returns 404 with standard error format for unknown routes', async () => {
    const res = await request(app).get('/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      error: {
        code: 'NOT_FOUND',
      },
    });
    expect(typeof res.body.error.message).toBe('string');
  });

  it('parseEnv throws clear error when required env vars are missing', () => {
    expect(() => parseEnv({})).toThrow(/Invalid environment configuration/);
  });
});
