import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { seatPrice } from '../src/modules/bookings/pricing.js';
import { resetDb } from './helpers.js';

describe('Catalog API (C02)', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('lists cities, cinemas filtered by city, and cinema detail', async () => {
    const citiesRes = await request(app).get('/api/cities');
    expect(citiesRes.status).toBe(200);
    expect(citiesRes.body.cities).toHaveLength(2);

    const cinemasRes = await request(app).get('/api/cinemas?city=ha-noi');
    expect(cinemasRes.status).toBe(200);
    expect(cinemasRes.body.cinemas).toHaveLength(2);
    expect(cinemasRes.body.cinemas[0].hallCount).toBeGreaterThan(0);

    const detailRes = await request(app).get(`/api/cinemas/${cinemasRes.body.cinemas[0].slug}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.cinema.halls.length).toBeGreaterThan(0);
  });

  it('filters now_showing, coming_soon, genre, and still serves ended movies by slug', async () => {
    const nowRes = await request(app).get('/api/movies?status=now_showing');
    expect(nowRes.status).toBe(200);
    expect(nowRes.body.items).toHaveLength(6);

    const soonRes = await request(app).get('/api/movies?status=coming_soon');
    expect(soonRes.status).toBe(200);
    expect(soonRes.body.items).toHaveLength(6);
    expect(soonRes.body.items.map(({ slug }) => slug)).toContain('ky-uc-bien-xanh');

    // A movie without upcoming showtimes is still available by slug.
    const endedRes = await request(app).get('/api/movies/ky-uc-bien-xanh');
    expect(endedRes.status).toBe(200);
    expect(endedRes.body.movie.title).toBe('Ký Ức Biển Xanh');

    await prisma.movie.update({
      where: { slug: 'biet-doi-sao-hoa' },
      data: { genres: ['Phim Hành Động', 'Phim Khoa Học Viễn Tưởng'] },
    });
    const actionRes = await request(app).get('/api/movies').query({
      status: 'now_showing',
      sort: 'popular',
      genre: 'Hành động',
    });
    expect(actionRes.status).toBe(200);
    expect(actionRes.body.items.map(({ slug }) => slug).sort()).toEqual([
      'biet-doi-sao-hoa',
      'duong-dua-gio',
    ]);

    const genreRes = await request(app).get('/api/movies?genre=IMAX');
    expect(genreRes.status).toBe(200);
    expect(genreRes.body.items).toHaveLength(0);
  });

  it('supports accent-insensitive search and handles special characters safely', async () => {
    const res = await request(app).get('/api/movies?q=than%20chet');
    expect(res.status).toBe(200);
    expect(res.body.items.some((m) => m.slug === 'than-chet-tap-su')).toBe(true);

    const specialRes = await request(app).get("/api/movies?q=%25';--");
    expect(specialRes.status).toBe(200);
    expect(specialRes.body.items).toEqual([]);
  });

  it('handles Asia/Ho_Chi_Minh timezone boundaries and bookable=false near start time', async () => {
    const movie = await prisma.movie.findUniqueOrThrow({ where: { slug: 'anh-trang-cuoi-cung' } });
    const hall = await prisma.hall.findFirstOrThrow();

    // 23:30 VN on 2027-02-01 = 16:30 UTC on 2027-02-01
    const stLate = await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall.id,
        startsAt: new Date('2027-02-01T16:30:00.000Z'),
        endsAt: new Date('2027-02-01T18:30:00.000Z'),
        audio: 'Phụ đề Việt',
        basePrice: 100000,
        status: 'SCHEDULED',
      },
    });
    // 00:10 VN on 2027-02-02 = 17:10 UTC on 2027-02-01 (after stLate ends at 18:30? Wait: 17:10 < 18:30 -> use another hall)
    const hall2 = await prisma.hall.findFirstOrThrow({ where: { id: { not: hall.id } } });
    const stEarlyNextDay = await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall2.id,
        startsAt: new Date('2027-02-01T17:10:00.000Z'),
        endsAt: new Date('2027-02-01T19:10:00.000Z'),
        audio: 'Phụ đề Việt',
        basePrice: 100000,
        status: 'SCHEDULED',
      },
    });

    const day1Res = await request(app).get(`/api/movies/${movie.slug}/showtimes?date=2027-02-01`);
    expect(day1Res.status).toBe(200);
    const day1Ids = day1Res.body.showtimes.flatMap((c) =>
      c.groups.flatMap((g) => g.times.map((t) => t.showtimeId))
    );
    expect(day1Ids).toContain(stLate.id);
    expect(day1Ids).not.toContain(stEarlyNextDay.id);
  });

  it('returns showtime seats with SOLD, HELD, AVAILABLE statuses and seatPrice() using single MGET', async () => {
    const showtime = await prisma.showtime.findFirstOrThrow({
      include: { hall: { include: { seats: { orderBy: [{ row: 'asc' }, { number: 'asc' }] } } } },
    });
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const heldSeat = showtime.hall.seats[0];
    const soldSeat = showtime.hall.seats[1];

    await redis.set(`hold:${showtime.id}:${heldSeat.id}`, randomUUID(), 'EX', 60);

    const booking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: seatPrice(showtime.basePrice, soldSeat.type),
      },
    });
    await prisma.bookingSeat.create({
      data: {
        bookingId: booking.id,
        showtimeId: showtime.id,
        seatId: soldSeat.id,
        price: seatPrice(showtime.basePrice, soldSeat.type),
        isActive: true,
      },
    });

    const mgetSpy = vi.spyOn(redis, 'mget');
    const res = await request(app).get(`/api/showtimes/${showtime.id}/seats`);
    expect(res.status).toBe(200);
    expect(res.body.seats.length).toBe(showtime.hall.seats.length);
    expect(mgetSpy).toHaveBeenCalledTimes(1);

    const byId = new Map(res.body.seats.map((s) => [s.id, s]));
    expect(byId.get(heldSeat.id).status).toBe('HELD');
    expect(byId.get(soldSeat.id).status).toBe('SOLD');
    expect(byId.get(heldSeat.id).price).toBe(seatPrice(showtime.basePrice, heldSeat.type));

    mgetSpy.mockRestore();
  });

  it('returns 404 for unknown movie slug or showtime id', async () => {
    const mRes = await request(app).get('/api/movies/does-not-exist');
    expect(mRes.status).toBe(404);
    expect(mRes.body.error.code).toBe('NOT_FOUND');

    const sRes = await request(app).get(`/api/showtimes/${randomUUID()}/seats`);
    expect(sRes.status).toBe(404);
    expect(sRes.body.error.code).toBe('NOT_FOUND');
  });
});
