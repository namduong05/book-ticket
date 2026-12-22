import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('deletes films without upcoming screenings and preserves booking history', async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const remove = (id) => request(app).delete(`/api/admin/movies/${id}`)
      .set('Authorization', `Bearer ${signToken(admin)}`);
    const future = await prisma.movie.findFirstOrThrow({
      where: { showtimes: { some: { startsAt: { gt: new Date() } } } },
    });
    expect((await remove(future.id)).body.error.code).toBe('MOVIE_HAS_SHOWTIMES');

    const past = await prisma.movie.findFirstOrThrow({
      where: { showtimes: { some: { bookings: { some: {} } } } },
    });
    await prisma.showtime.updateMany({
      where: { movieId: past.id, startsAt: { gte: new Date() } },
      data: { status: 'CANCELLED' },
    });
    expect((await remove(past.id)).body.error.code).toBe('MOVIE_HAS_BOOKINGS');

    const unscheduled = await prisma.movie.findFirstOrThrow({ where: { showtimes: { none: {} } } });
    expect((await remove(unscheduled.id)).status).toBe(204);
    expect(await prisma.movie.findUnique({ where: { id: unscheduled.id } })).toBeNull();
  });

  it('searches TMDB, previews its rating and saves edited movie info without duplicates', async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const mockFetch = vi.fn(async (url) => {
      const requestUrl = new URL(url);
      if (requestUrl.pathname.endsWith('/search/movie')) {
        return globalThis.Response.json({ results: [{ id: 550, title: 'Phim thử nghiệm', poster_path: '/poster.jpg' }] });
      }
      const localized = requestUrl.searchParams.get('language') === 'vi-VN';

      return globalThis.Response.json({
        title: localized ? 'Phim thử nghiệm' : 'Test movie',
        overview: localized ? '' : 'English synopsis',
        original_language: 'en',
        runtime: 100,
        release_date: '2026-12-01',
        genres: [{ name: 'Drama' }],
        poster_path: '/poster.jpg',
        backdrop_path: '/backdrop.jpg',
        release_dates: { results: [
          { iso_3166_1: 'VN', release_dates: [{ type: 3, certification: requestUrl.pathname.endsWith('/550') ? 'T18' : '' }] },
          { iso_3166_1: 'US', release_dates: [{ type: 3, certification: 'PG-13' }] },
        ] },
        videos: { results: localized ? [] : [{ site: 'YouTube', type: 'Trailer', key: 'abcdefghijk' }] },
      });
    });
    vi.stubEnv('TMDB_READ_ACCESS_TOKEN', 'test-token');
    vi.stubGlobal('fetch', mockFetch);
    try {
      const authorization = `Bearer ${signToken(admin)}`;
      const search = await request(app).get('/api/admin/tmdb/movies?q=phim')
        .set('Authorization', authorization);
      expect(search.status).toBe(200);
      expect(search.body.movies).toMatchObject([{ tmdbId: 550, title: 'Phim thử nghiệm' }]);

      const preview = (id) => request(app).get(`/api/admin/tmdb/movies/${id}`)
        .set('Authorization', authorization);
      const vn = await preview(550);
      expect(vn.status).toBe(200);
      expect(vn.body.movie.ratingSuggestion).toEqual({ country: 'VN', certification: 'T18', ageRating: 'T18' });
      const us = await preview(551);
      expect(us.status).toBe(200);
      expect(us.body.movie.ratingSuggestion).toEqual({ country: 'US', certification: 'PG-13', ageRating: 'T13' });
      expect(await prisma.movie.count({ where: { tmdbId: 550 } })).toBe(0);

      const importMovie = (ageRating, edits = {}) => request(app)
        .post('/api/admin/movies/import-tmdb')
        .set('Authorization', `Bearer ${signToken(admin)}`)
        .send({ tmdbId: 550, ageRating, ...edits });

      const first = await importMovie('T16');
      expect(first.status).toBe(200);
      expect(first.body.movie).toMatchObject({
        tmdbId: 550,
        title: 'Phim thử nghiệm',
        synopsis: 'English synopsis',
        posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
        trailerUrl: 'https://www.youtube-nocookie.com/embed/abcdefghijk',
      });
      const second = await importMovie('T18', {
        title: 'Tên đã duyệt',
        posterUrl: 'https://example.com/approved.jpg',
        durationMin: 105,
        synopsis: 'Mô tả đã duyệt',
      });
      expect(second.status).toBe(200);
      expect(second.body.movie).toMatchObject({
        id: first.body.movie.id,
        ageRating: 'T18',
        title: 'Tên đã duyệt',
        posterUrl: 'https://example.com/approved.jpg',
        durationMin: 105,
        synopsis: 'Mô tả đã duyệt',
      });
      expect(await prisma.movie.count({ where: { tmdbId: 550 } })).toBe(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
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

  it('serves real dashboard data only to admins', async () => {
    const [admin, member] = await Promise.all([
      prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } }),
      prisma.user.findFirstOrThrow({ where: { role: 'USER' } }),
    ]);
    const getDashboard = (user) => request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${signToken(user)}`);

    expect((await getDashboard(member)).status).toBe(403);
    const response = await getDashboard(admin);
    expect(response.status).toBe(200);
    expect(response.body.stats.movieCount).toBe(await prisma.movie.count());
    expect(response.body.stats.ticketsSold).toBe(await prisma.bookingSeat.count({
      where: { isActive: true, booking: { status: 'CONFIRMED' } },
    }));
    expect(response.body.halls.length).toBeGreaterThan(0);
    expect(response.body.showtimes.length).toBeLessThanOrEqual(25);
  });

  it('aggregates successful payments and their tickets by Vietnamese calendar periods', async () => {
    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const hall = await prisma.hall.findFirstOrThrow({ include: { seats: { take: 1 } } });
    const showtime = await prisma.showtime.findFirstOrThrow({
      where: { hallId: hall.id, bookingSeats: { none: {} } },
    });
    const yesterday = new Date(Date.now() + 7 * 3600_000 - 86400_000).toISOString().slice(0, 10);
    const atLocalMidnight = new Date(`${yesterday}T00:00:00+07:00`);
    const booking = await prisma.booking.create({
      data: {
        id: randomUUID(), userId: user.id, showtimeId: showtime.id, status: 'CONFIRMED', totalAmount: 90000,
        bookingSeats: { create: { showtimeId: showtime.id, seatId: hall.seats[0].id, price: 90000 } },
      },
    });
    await prisma.payment.createMany({ data: [
      { bookingId: booking.id, amount: 90000, status: 'SUCCEEDED', idempotencyKey: randomUUID(), createdAt: atLocalMidnight },
      { bookingId: booking.id, amount: 50000, status: 'FAILED', idempotencyKey: randomUUID(), createdAt: atLocalMidnight },
    ] });

    const fetchHistory = (period, actor = admin) => request(app)
      .get('/api/admin/sales-history')
      .query({ period })
      .set('Authorization', `Bearer ${signToken(actor)}`);
    expect((await fetchHistory('day', user)).status).toBe(403);

    for (const [period, count, date] of [
      ['day', 30, yesterday],
      ['month', 12, `${yesterday.slice(0, 7)}-01`],
      ['year', 5, `${yesterday.slice(0, 4)}-01-01`],
    ]) {
      const response = await fetchHistory(period);
      expect(response.status).toBe(200);
      expect(response.body.points).toHaveLength(count);
      expect(response.body.points.find((point) => point.date === date)).toEqual({
        date, revenue: 90000, ticketsSold: 1,
      });
      expect(response.body.points.filter((point) => point.revenue === 0)).toHaveLength(count - 1);
    }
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

    const getAvailability = (startsAt) => request(app)
      .get('/api/admin/showtimes/availability')
      .query({ movieId: movie.id, startsAt })
      .set('Authorization', `Bearer ${token}`);

    const otherHall = await prisma.hall.findFirstOrThrow({ where: { id: { not: hall.id } } });
    const occupied = await getAvailability(firstRes.body.showtime.startsAt);
    expect(occupied.status).toBe(200);
    expect(occupied.body.unavailableHallIds).toContain(hall.id);
    expect(occupied.body.unavailableHallIds).not.toContain(otherHall.id);

    const adjacent = await getAvailability(firstRes.body.showtime.endsAt);
    expect(adjacent.status).toBe(200);
    expect(adjacent.body.unavailableHallIds).not.toContain(hall.id);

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
    const updatedMovie = await prisma.movie.findUniqueOrThrow({ where: { id: hideRes.body.review.movieId } });
    const visible = await prisma.review.aggregate({
      where: { movieId: updatedMovie.id, isHidden: false },
      _sum: { rating: true },
      _count: true,
    });
    expect(updatedMovie.ratingCount).toBe(visible._count);
    expect(updatedMovie.ratingSum).toBe(visible._sum.rating ?? 0);
      expect(hideRes.body.review.isHidden).toBe(true);
    }
  });
});
