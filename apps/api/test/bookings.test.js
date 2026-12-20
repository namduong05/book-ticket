import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { buildHoldKey } from '../src/modules/bookings/seat-hold.service.js';
import { findBookableShowtime, resetDb } from './helpers.js';

function signTokenForUser(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

describe('POST /api/bookings (createBooking)', () => {
  const app = createApp({ prisma, redis });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('allows exactly 1 x 201 and 49 x 409 when 50 concurrent users book the same seat', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();
    const tokens = users.map(signTokenForUser);

    const requests = Array.from({ length: 50 }, (_, idx) =>
      request(app)
        .post('/api/bookings')
        .set('Authorization', `Bearer ${tokens[idx % tokens.length]}`)
        .send({ showtimeId: showtime.id, seatIds: [seat.id] })
    );

    const responses = await Promise.all(requests);
    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(49);

    const activeCount = await prisma.bookingSeat.count({
      where: { seatId: seat.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });
    expect(activeCount).toBe(1);
  });

  it('prevents double booking via Postgres partial unique index even if Redis loses hold key, and releases loser hold', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();

    const resA = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signTokenForUser(users[0])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(resA.status).toBe(201);

    // Simulate Redis data loss
    await redis.del(buildHoldKey(showtime.id, seat.id));

    const resB = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signTokenForUser(users[1])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });

    expect(resB.status).toBe(409);
    expect(resB.body.error.code).toBe('SEAT_UNAVAILABLE');
    // B's temporary Redis hold must be released
    expect(await redis.get(buildHoldKey(showtime.id, seat.id))).toBeNull();
  });

  it('rejects seats belonging to another hall, too many seats, and duplicate seatIds with 400', async () => {
    const showtime = await findBookableShowtime();
    const seats = await prisma.seat.findMany({ where: { hallId: showtime.hallId }, take: env.MAX_SEATS_PER_BOOKING + 1 });
    const user = await prisma.user.findFirstOrThrow();
    const token = signTokenForUser(user);

    const otherSeat = await prisma.seat.findFirstOrThrow({
      where: { hallId: { not: showtime.hallId } },
    });

    const wrongHallRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: [otherSeat.id] });
    expect(wrongHallRes.status).toBe(400);

    const tooManyRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: seats.map((s) => s.id) });
    expect(tooManyRes.status).toBe(400);

    const dupRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: [seats[0].id, seats[0].id] });
    expect(dupRes.status).toBe(400);
  });

  it('returns 409 when seat is already SOLD', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();

    const soldBooking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: showtime.basePrice,
      },
    });
    await prisma.bookingSeat.create({
      data: { bookingId: soldBooking.id, seatId: seat.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signTokenForUser(user)}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SEAT_UNAVAILABLE');
  });

  it('returns 503 and leaves no DB records when Redis fails', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();

    const spy = vi.spyOn(redis, 'holdSeatsLua').mockRejectedValueOnce(new Error('Redis down'));

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signTokenForUser(user)}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });

    spy.mockRestore();

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(await prisma.booking.count({ where: { showtimeId: showtime.id } })).toBe(0);
  });

  it('lazily expires overdue PENDING bookings without Redis key so new users can book', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();

    const overdueBooking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: users[0].id,
        showtimeId: showtime.id,
        status: 'PENDING',
        totalAmount: showtime.basePrice,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await prisma.bookingSeat.create({
      data: { bookingId: overdueBooking.id, seatId: seat.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signTokenForUser(users[1])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });

    expect(res.status).toBe(201);

    const updatedOld = await prisma.booking.findUniqueOrThrow({
      where: { id: overdueBooking.id },
    });
    expect(updatedOld.status).toBe('EXPIRED');
  });
});
