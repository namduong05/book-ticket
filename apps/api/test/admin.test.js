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
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name, role: user.role },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '15m' }
  );
}

describe('Admin API (C13)', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('returns 403 FORBIDDEN when a non-admin user calls admin endpoints', async () => {
    const regularUser = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const res = await request(app)
      .post('/api/admin/showtimes')
      .set('Authorization', `Bearer ${signToken(regularUser)}`)
      .send({
        movieId: randomUUID(),
        hallId: randomUUID(),
        startsAt: '2027-03-01T10:00:00.000Z',
        basePrice: 90000,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 409 SHOWTIME_OVERLAP when creating overlapping showtime in the same hall', async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const movie = await prisma.movie.findFirstOrThrow();
    const hall = await prisma.hall.findFirstOrThrow();
    const token = signToken(admin);

    const firstRes = await request(app)
      .post('/api/admin/showtimes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        movieId: movie.id,
        hallId: hall.id,
        startsAt: '2027-04-01T10:00:00.000Z',
        basePrice: 90000,
      });
    expect(firstRes.status).toBe(201);

    const overlapRes = await request(app)
      .post('/api/admin/showtimes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        movieId: movie.id,
        hallId: hall.id,
        startsAt: '2027-04-01T10:30:00.000Z',
        basePrice: 90000,
      });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe('SHOWTIME_OVERLAP');
  });

  it('blocks cancelling a showtime with CONFIRMED bookings and hides reviews', async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const regularUser = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const showtime = await prisma.showtime.findFirstOrThrow();
    const token = signToken(admin);

    await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: regularUser.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: 90000,
      },
    });

    const cancelRes = await request(app)
      .post(`/api/admin/showtimes/${showtime.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.error.code).toBe('HAS_CONFIRMED_BOOKINGS');

    const review = await prisma.review.findFirst({ include: { movie: true } });
    if (review) {
      const hideRes = await request(app)
        .patch(`/api/admin/reviews/${review.id}/hide`)
        .set('Authorization', `Bearer ${token}`)
        .send({ isHidden: true });
      expect(hideRes.status).toBe(200);
      expect(hideRes.body.review.isHidden).toBe(true);
    }
  });
});
