import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { findBookableShowtime, resetDb } from './helpers.js';

describe('Showtimes and seat map endpoints', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('returns showtime details', async () => {
    const showtime = await findBookableShowtime();
    const res = await request(app).get(`/api/showtimes/${showtime.id}`);
    expect(res.status).toBe(200);
    expect(res.body.showtime.id).toBe(showtime.id);
  });

  it('returns 404 when showtime does not exist', async () => {
    const missingId = randomUUID();
    const detailRes = await request(app).get(`/api/showtimes/${missingId}`);
    expect(detailRes.status).toBe(404);
    expect(detailRes.body.error.code).toBe('NOT_FOUND');

    const seatsRes = await request(app).get(`/api/showtimes/${missingId}/seats`);
    expect(seatsRes.status).toBe(404);
    expect(seatsRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns seats with AVAILABLE, HELD, and SOLD statuses using single MGET', async () => {
    const showtime = await findBookableShowtime();
    const user = await prisma.user.findFirstOrThrow();
    const seats = await prisma.seat.findMany({
      where: { hallId: showtime.hallId },
      orderBy: [{ row: 'asc' }, { number: 'asc' }],
    });
    const heldSeat = seats[0];
    const soldSeat = seats[1];

    // Mark seat 0 as HELD in Redis
    await redis.set(`hold:${showtime.id}:${heldSeat.id}`, randomUUID(), 'EX', 60);

    // Mark seat 1 as SOLD in Postgres (CONFIRMED booking)
    const booking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: showtime.basePrice,
      },
    });
    await prisma.bookingSeat.create({
      data: {
        bookingId: booking.id,
        seatId: soldSeat.id,
        showtimeId: showtime.id,
        price: showtime.basePrice,
        isActive: true,
      },
    });

    const mgetSpy = vi.spyOn(redis, 'mget');

    const res = await request(app).get(`/api/showtimes/${showtime.id}/seats`);

    expect(res.status).toBe(200);
    expect(res.body.seats).toHaveLength(seats.length);
    expect(mgetSpy).toHaveBeenCalledTimes(1);

    const byId = new Map(res.body.seats.map((s) => [s.id, s]));
    expect(byId.get(heldSeat.id).status).toBe('HELD');
    expect(byId.get(soldSeat.id).status).toBe('SOLD');
    expect(byId.get(seats[2].id).status).toBe('AVAILABLE');

    mgetSpy.mockRestore();
  });
});
