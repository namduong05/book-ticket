import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { resetDb } from './helpers.js';

describe('Auth endpoints', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
  });

  it('registers, logs in, fetches /me, refreshes token, and logs out', async () => {
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'user@example.com',
      password: 'Password123!',
      name: 'Test User',
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.email).toBe('user@example.com');
    expect(regRes.body.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(regRes.body)).not.toContain('Password123!');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'user@example.com',
      password: 'Password123!',
    });

    expect(loginRes.status).toBe(200);
    expect(typeof loginRes.body.accessToken).toBe('string');
    expect(loginRes.body.user.passwordHash).toBeUndefined();
    const cookies = loginRes.headers['set-cookie'];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toContain('refresh_token=');
    expect(cookies[0]).toContain('HttpOnly');

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('user@example.com');

    const refreshRes = await request(app).post('/api/auth/refresh').set('Cookie', cookies);
    expect(refreshRes.status).toBe(200);
    expect(typeof refreshRes.body.accessToken).toBe('string');
    const newCookies = refreshRes.headers['set-cookie'];
    expect(newCookies).toBeDefined();
    expect(newCookies[0]).not.toBe(cookies[0]);

    const logoutRes = await request(app).post('/api/auth/logout').set('Cookie', newCookies);
    expect(logoutRes.status).toBe(204);

    const afterLogout = await request(app).post('/api/auth/refresh').set('Cookie', newCookies);
    expect(afterLogout.status).toBe(401);
  });

  it('returns 409 when registering with duplicate email', async () => {
    await request(app).post('/api/auth/register').send({
      email: 'dup@example.com',
      password: 'Password123!',
      name: 'First',
    });

    const dupRes = await request(app).post('/api/auth/register').send({
      email: 'dup@example.com',
      password: 'Password123!',
      name: 'Second',
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('returns 401 with generic message for wrong password or unknown email', async () => {
    await request(app).post('/api/auth/register').send({
      email: 'real@example.com',
      password: 'Password123!',
      name: 'Real',
    });

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'real@example.com',
      password: 'WrongPassword!',
    });
    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nope@example.com',
      password: 'WrongPassword!',
    });

    expect(wrongPass.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPass.body.error.message).toBe(unknownEmail.body.error.message);
  });

  it('returns 401 on /me without token or with expired token', async () => {
    const noToken = await request(app).get('/api/auth/me');
    expect(noToken.status).toBe(401);

    const expiredToken = jwt.sign(
      { sub: '00000000-0000-4000-8000-000000000001', email: 'a@b.com', name: 'A' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
  });

  it('revokes all user sessions when an old refresh token is reused', async () => {
    await request(app).post('/api/auth/register').send({
      email: 'reuse@example.com',
      password: 'Password123!',
      name: 'Reuse',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'reuse@example.com',
      password: 'Password123!',
    });
    const oldCookies = loginRes.headers['set-cookie'];

    const refreshRes = await request(app).post('/api/auth/refresh').set('Cookie', oldCookies);
    expect(refreshRes.status).toBe(200);
    const newCookies = refreshRes.headers['set-cookie'];

    // Reuse old token -> should trigger reuse detection and revoke all sessions
    const reuseRes = await request(app).post('/api/auth/refresh').set('Cookie', oldCookies);
    expect(reuseRes.status).toBe(401);

    // Even the newly issued token is now revoked
    const revokedNew = await request(app).post('/api/auth/refresh').set('Cookie', newCookies);
    expect(revokedNew.status).toBe(401);
  });

  it('rate limits login attempts after 10 requests', async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post('/api/auth/login').send({
        email: 'brute@example.com',
        password: 'Password123!',
      });
      expect(res.status).toBe(401);
    }

    const limitedRes = await request(app).post('/api/auth/login').send({
      email: 'brute@example.com',
      password: 'Password123!',
    });
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.body.error.code).toBe('RATE_LIMITED');
  });
});
