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

describe('Gated movie reviews (C03)', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('rejects users without a watched CONFIRMED booking (403)', async () => {
    const user = await prisma.user.create({
      data: {
        email: 'noreview@ticketrush.dev',
        name: 'Chưa Xem',
        displayName: 'Chưa X.',
        passwordHash: 'hash',
      },
    });
    const futureShowtime = await prisma.showtime.findFirstOrThrow({
      where: { endsAt: { gt: new Date() } },
      include: { movie: true },
    });
    const movie = futureShowtime.movie;
    const token = signToken(user);

    // No booking -> 403
    const res1 = await request(app)
      .post(`/api/movies/${movie.slug}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, content: 'Phim rất hay nhưng chưa xem!' });
    expect(res1.status).toBe(403);
    expect(res1.body.error.code).toBe('NOT_ELIGIBLE_TO_REVIEW');

    // CONFIRMED booking for a FUTURE showtime (not ended yet) -> 403
    await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: futureShowtime.id,
        status: 'CONFIRMED',
        totalAmount: 90000,
      },
    });
    const res2 = await request(app)
      .post(`/api/movies/${movie.slug}/reviews`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 5, content: 'Suất chiếu chưa kết thúc!' });
    expect(res2.status).toBe(403);
  });

  it('creates review atomically, prevents duplicates across 20 concurrent requests, and updates/deletes ratingSum', async () => {
    const user = await prisma.user.create({
      data: {
        email: 'eligible@ticketrush.dev',
        name: 'Nguyễn Văn Hùng',
        displayName: 'Nguyễn H.',
        passwordHash: 'hash',
      },
    });
    const pastShowtime = await prisma.showtime.findFirstOrThrow({
      where: { endsAt: { lt: new Date() } },
      include: { movie: true, hall: { include: { cinema: true } } },
    });
    const { movie } = pastShowtime;

    await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: pastShowtime.id,
        status: 'CONFIRMED',
        totalAmount: 90000,
      },
    });

    const token = signToken(user);
    const getPastTickets = () => request(app)
      .get('/api/bookings?scope=past')
      .set('Authorization', `Bearer ${token}`);
    const pastTickets = await getPastTickets();
    expect(pastTickets.status).toBe(200);
    expect(pastTickets.body.items).toMatchObject([
      { reviewable: true, alreadyReviewed: false, showtime: { id: pastShowtime.id } },
    ]);

    const beforeMovie = await prisma.movie.findUniqueOrThrow({ where: { id: movie.id } });

    // 20 concurrent review creations -> exactly 1 x 201, others 409 or 429
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post(`/api/movies/${movie.slug}/reviews`)
          .set('Authorization', `Bearer ${token}`)
          .send({ rating: 5, title: 'Tuyệt vời', content: 'Phim rất hay, âm thanh sống động.' })
      )
    );

    const created = responses.filter((r) => r.status === 201);
    expect(created).toHaveLength(1);
    expect(created[0].body.review.authorName).toBe('Nguyễn H.');
    expect(created[0].body.review.watchedAt.cinemaName).toBe(pastShowtime.hall.cinema.name);
    expect(JSON.stringify(created[0].body)).not.toContain('eligible@ticketrush.dev');

    const reviewedTickets = await getPastTickets();
    expect(reviewedTickets.body.items).toMatchObject([
      { reviewable: false, alreadyReviewed: true },
    ]);

    const afterCreate = await prisma.movie.findUniqueOrThrow({ where: { id: movie.id } });
    expect(afterCreate.ratingCount).toBe(beforeMovie.ratingCount + 1);
    expect(afterCreate.ratingSum).toBe(beforeMovie.ratingSum + 5);

    // Update rating 5 -> 3 (delta -2)
    const patchRes = await request(app)
      .patch(`/api/movies/${movie.slug}/reviews/me`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 3 });
    expect(patchRes.status).toBe(200);
    const afterPatch = await prisma.movie.findUniqueOrThrow({ where: { id: movie.id } });
    expect(afterPatch.ratingSum).toBe(beforeMovie.ratingSum + 3);

    // Delete review -> back to original
    const delRes = await request(app)
      .delete(`/api/movies/${movie.slug}/reviews/me`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(204);
    const afterDel = await prisma.movie.findUniqueOrThrow({ where: { id: movie.id } });
    expect(afterDel.ratingCount).toBe(beforeMovie.ratingCount);
    expect(afterDel.ratingSum).toBe(beforeMovie.ratingSum);
  });

  it('excludes hidden reviews from listing and summary, and serves featured reviews', async () => {
    const movie = await prisma.movie.findFirstOrThrow();
    const listBefore = await request(app).get(`/api/movies/${movie.slug}/reviews`);
    expect(listBefore.status).toBe(200);
    const countBefore = listBefore.body.summary.count;

    if (countBefore > 0) {
      const firstId = listBefore.body.items[0].id;
      await prisma.review.update({ where: { id: firstId }, data: { isHidden: true } });

      const listAfter = await request(app).get(`/api/movies/${movie.slug}/reviews`);
      expect(listAfter.body.summary.count).toBe(countBefore - 1);
      expect(listAfter.body.items.some((r) => r.id === firstId)).toBe(false);
    }

    const featuredRes = await request(app).get('/api/reviews/featured');
    expect(featuredRes.status).toBe(200);
    expect(featuredRes.body.reviews.length).toBeLessThanOrEqual(6);
    for (const r of featuredRes.body.reviews) {
      expect(r.rating).toBeGreaterThanOrEqual(4);
    }
  });
});
