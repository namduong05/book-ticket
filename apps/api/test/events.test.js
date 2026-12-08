import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { resetDb } from './helpers.js';

describe('Events and seat map endpoints', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('lists events and returns event detail', async () => {
    const listRes = await request(app).get('/api/events');
    expect(listRes.status).toBe(200);
    expect(listRes.body.events).toHaveLength(1);
    const event = listRes.body.events[0];
    expect(event.name).toBe('Concert Demo');

    const detailRes = await request(app).get(`/api/events/${event.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.event.id).toBe(event.id);
  });

  it('returns 404 when event does not exist', async () => {
    const missingId = randomUUID();
    const detailRes = await request(app).get(`/api/events/${missingId}`);
    expect(detailRes.status).toBe(404);
    expect(detailRes.body.error.code).toBe('NOT_FOUND');

    const seatsRes = await request(app).get(`/api/events/${missingId}/seats`);
    expect(seatsRes.status).toBe(404);
    expect(seatsRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 100 seats with AVAILABLE, HELD, and SOLD statuses using single MGET', async () => {
    const event = await prisma.event.findFirstOrThrow();
    const user = await prisma.user.findFirstOrThrow();
    const seats = await prisma.seat.findMany({
      where: { eventId: event.id },
      orderBy: [{ row: 'asc' }, { number: 'asc' }],
    });
    const heldSeat = seats[0];
    const soldSeat = seats[1];

    // Mark seat 0 as HELD in Redis
    await redis.set(`hold:${event.id}:${heldSeat.id}`, randomUUID(), 'EX', 60);

    // Mark seat 1 as SOLD in Postgres (CONFIRMED booking)
    const booking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        eventId: event.id,
        status: 'CONFIRMED',
        totalAmount: soldSeat.price,
      },
    });
    await prisma.bookingSeat.create({
      data: {
        bookingId: booking.id,
        seatId: soldSeat.id,
        isActive: true,
      },
    });

    const mgetSpy = vi.spyOn(redis, 'mget');

    const res = await request(app).get(`/api/events/${event.id}/seats`);

    expect(res.status).toBe(200);
    expect(res.body.seats).toHaveLength(100);
    expect(mgetSpy).toHaveBeenCalledTimes(1);

    const byId = new Map(res.body.seats.map((s) => [s.id, s]));
    expect(byId.get(heldSeat.id).status).toBe('HELD');
    expect(byId.get(soldSeat.id).status).toBe('SOLD');
    expect(byId.get(seats[2].id).status).toBe('AVAILABLE');

    mgetSpy.mockRestore();
  });
});
