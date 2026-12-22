import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { createCatalogService, todayDateStrVN } from '../src/modules/catalog/catalog.service.js';
import { resetDb } from './helpers.js';

describe('Movie views, trending & featured (C04)', () => {
  const app = createApp({ prisma, redis });
  const catalogService = createCatalogService({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('deduplicates views per viewer within VIEW_DEDUPE_SECONDS and counts different viewers separately', async () => {
    const movie = await prisma.movie.findFirstOrThrow();
    const dayKey = todayDateStrVN().replaceAll('-', '');
    const viewsKey = `mv:views:${movie.id}:${dayKey}`;

    // Same viewer 5 times -> +1
    for (let i = 0; i < 5; i += 1) {
      await catalogService.recordMovieView(movie.id, 'user-1');
    }
    expect(Number(await redis.get(viewsKey))).toBe(1);

    // Different viewer -> +1 (total 2)
    await catalogService.recordMovieView(movie.id, 'user-2');
    expect(Number(await redis.get(viewsKey))).toBe(2);
  });

  it('ranks trending by views7d + 5 * ticketsSold7d and caches results in Redis', async () => {
    await prisma.bookingSeat.deleteMany();
    const movies = await prisma.movie.findMany({ where: { showtimes: { some: {} } }, take: 2 });
    const [movieA, movieB] = movies;
    const dayKey = todayDateStrVN().replaceAll('-', '');

    // Movie A: 10 views, 0 tickets -> score = 10
    await redis.set(`mv:views:${movieA.id}:${dayKey}`, '10');

    // Movie B: 2 views, 2 tickets -> score = 2 + 5*2 = 12 (beats Movie A)
    await redis.set(`mv:views:${movieB.id}:${dayKey}`, '2');
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const showtimeB = await prisma.showtime.findFirstOrThrow({
      where: { movieId: movieB.id },
      include: { hall: { include: { seats: { take: 2 } } } },
    });
    const bookingId = randomUUID();
    await prisma.booking.create({
      data: {
        id: bookingId,
        userId: user.id,
        showtimeId: showtimeB.id,
        status: 'CONFIRMED',
        totalAmount: 180000,
        bookingSeats: {
          create: showtimeB.hall.seats.map((s) => ({
            showtimeId: showtimeB.id,
            seatId: s.id,
            price: 90000,
            isActive: true,
          })),
        },
      },
    });

    const res1 = await request(app).get('/api/movies/trending?limit=10');
    expect(res1.status).toBe(200);
    const idxA = res1.body.movies.findIndex((m) => m.id === movieA.id);
    const idxB = res1.body.movies.findIndex((m) => m.id === movieB.id);
    expect(idxB).toBeLessThan(idxA);

    // Second call uses Redis cache without querying DB
    const queryRawSpy = vi.spyOn(prisma, '$queryRaw');
    const res2 = await request(app).get('/api/movies/trending?limit=10');
    expect(res2.status).toBe(200);
    expect(queryRawSpy).not.toHaveBeenCalled();
    queryRawSpy.mockRestore();
  });

  it('returns up to 5 featured movies ordered by featuredOrder', async () => {
    await prisma.movie.update({
      where: { slug: 'ky-uc-bien-xanh' },
      data: { isFeatured: true, featuredOrder: 0 },
    });
    const res = await request(app).get('/api/movies/featured');
    expect(res.status).toBe(200);
    expect(res.body.movies[0]?.slug).toBe('ky-uc-bien-xanh');
    expect(res.body.movies.length).toBeLessThanOrEqual(5);
  });

  it('syncDailyMovieViews is idempotent when run twice', async () => {
    const movie = await prisma.movie.findFirstOrThrow();
    const dayKey = todayDateStrVN().replaceAll('-', '');
    await redis.set(`mv:views:${movie.id}:${dayKey}`, '42');

    await catalogService.syncDailyMovieViews();
    await catalogService.syncDailyMovieViews();

    const dateUtc = new Date(`${todayDateStrVN()}T00:00:00.000Z`);
    const stat = await prisma.movieDailyStat.findUniqueOrThrow({
      where: { movieId_date: { movieId: movie.id, date: dateUtc } },
    });
    expect(stat.views).toBe(42);
  });

  it('still returns 200 for GET /api/movies/:slug when Redis is down (fail-open)', async () => {
    const movie = await prisma.movie.findFirstOrThrow();
    const spy = vi.spyOn(redis, 'set').mockRejectedValueOnce(new Error('Redis down'));

    const res = await request(app).get(`/api/movies/${movie.slug}`);
    spy.mockRestore();

    expect(res.status).toBe(200);
    expect(res.body.movie.slug).toBe(movie.slug);
  });
});
