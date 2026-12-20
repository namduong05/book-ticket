import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { buildHoldKey } from '../src/modules/bookings/seat-hold.service.js';
import { findBookableShowtime, resetDb } from './helpers.js';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

describe('Booking cancellation & listing', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('cancels a PENDING booking, releases Redis hold, and allows another user to rebook', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();

    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(users[0])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${signToken(users[0])}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');
    expect(await redis.get(buildHoldKey(showtime.id, seat.id))).toBeNull();

    // Cancelling again returns 409 BOOKING_NOT_PENDING
    const cancelAgain = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${signToken(users[0])}`);
    expect(cancelAgain.status).toBe(409);
    expect(cancelAgain.body.error.code).toBe('BOOKING_NOT_PENDING');

    // Another user can book the same seat
    const rebookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(users[1])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(rebookRes.status).toBe(201);
  });

  it('returns 409 when cancelling a CONFIRMED booking', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const token = signToken(user);

    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    const bookingId = createRes.body.id;

    await request(app)
      .post(`/api/bookings/${bookingId}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({});

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.error.code).toBe('BOOKING_NOT_PENDING');
  });

  it('paginates user bookings without duplicates or missing items when a new booking is inserted', async () => {
    const showtime = await findBookableShowtime();
    const seats = await prisma.seat.findMany({ where: { hallId: showtime.hallId }, take: 5 });
    const user = await prisma.user.findFirstOrThrow();
    const token = signToken(user);

    const createdIds = [];
    for (let i = 0; i < 4; i += 1) {
      const res = await request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${token}`)
        .send({ showtimeId: showtime.id, seatIds: [seats[i].id] });
      expect(res.status).toBe(201);
      createdIds.push(res.body.id);
    }

    const page1 = await request(app)
      .get('/api/bookings?scope=upcoming&limit=2')
      .set('Authorization', `Bearer ${token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.items).toHaveLength(2);
    expect(page1.body.nextCursor).toBeTruthy();

    // Insert a newer booking while paginating
    const newerRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: [seats[4].id] });
    expect(newerRes.status).toBe(201);

    const page2 = await request(app)
      .get(`/api/bookings?scope=upcoming&limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`)
      .set('Authorization', `Bearer ${token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.items).toHaveLength(2);
    expect(page2.body.nextCursor).toBeNull();

    const seenIds = [...page1.body.items, ...page2.body.items].map((b) => b.id);
    expect(new Set(seenIds).size).toBe(4);
    expect(seenIds.sort()).toEqual(createdIds.sort());
  });

  it('returns 403 when another user views a booking detail', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();

    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(users[0])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });

    const detailRes = await request(app)
      .get(`/api/bookings/${createRes.body.id}`)
      .set('Authorization', `Bearer ${signToken(users[1])}`);
    expect(detailRes.status).toBe(403);
    expect(detailRes.body.error.code).toBe('FORBIDDEN');
  });
});
