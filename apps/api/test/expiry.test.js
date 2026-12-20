import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { createExpiryQueue } from '../src/modules/bookings/expiry.queue.js';
import { createExpiryHandlers } from '../src/modules/bookings/expiry.worker.js';
import { buildHoldKey, createSeatHoldService } from '../src/modules/bookings/seat-hold.service.js';
import { findBookableShowtime, resetDb } from './helpers.js';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

describe('Booking expiry (BullMQ delayed job & sweeper)', () => {
  const seatHoldService = createSeatHoldService({ redis });
  let expiryQueue;
  let handlers;
  let workerHandle;
  let app;

  beforeAll(() => {
    expiryQueue = createExpiryQueue();
    handlers = createExpiryHandlers({ prisma, seatHoldService });
    workerHandle = handlers.startWorker();
    app = createApp({ prisma, redis, expiryQueue });
  });

  afterAll(async () => {
    await workerHandle.close();
    await expiryQueue.close();
  });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('expires unpaid booking via BullMQ delayed job and allows another user to rebook', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();

    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(users[0])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;

    // HOLD_TTL_SECONDS=2 in .env.test -> delay is 3s; wait 3.8s for worker to process
    await new Promise((resolve) => setTimeout(resolve, 3800));

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(updated.status).toBe('EXPIRED');

    const activeSeats = await prisma.bookingSeat.count({
      where: { bookingId, isActive: true },
    });
    expect(activeSeats).toBe(0);

    expect(await redis.get(buildHoldKey(showtime.id, seat.id))).toBeNull();

    const rebookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(users[1])}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(rebookRes.status).toBe(201);
  });

  it('sweeps overdue PENDING bookings that have no BullMQ job', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();

    const booking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'PENDING',
        totalAmount: showtime.basePrice,
        expiresAt: new Date(Date.now() - 10_000),
      },
    });
    await prisma.bookingSeat.create({
      data: { bookingId: booking.id, seatId: seat.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });

    const swept = await handlers.sweepExpiredBookings();
    expect(swept).toBe(1);

    const after = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(after.status).toBe('EXPIRED');
  });

  it('is idempotent when expireBooking is called twice and never expires CONFIRMED bookings', async () => {
    const showtime = await findBookableShowtime();
    const seats = await prisma.seat.findMany({ where: { hallId: showtime.hallId }, take: 2 });
    const user = await prisma.user.findFirstOrThrow();

    const pendingBooking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'PENDING',
        totalAmount: showtime.basePrice,
        expiresAt: new Date(Date.now() - 5000),
      },
    });
    await prisma.bookingSeat.create({
      data: { bookingId: pendingBooking.id, seatId: seats[0].id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });

    const first = await handlers.expireBooking(pendingBooking.id);
    const second = await handlers.expireBooking(pendingBooking.id);
    expect(first.expired).toBe(true);
    expect(second.expired).toBe(false);

    const confirmedBooking = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtime.id,
        status: 'CONFIRMED',
        totalAmount: showtime.basePrice,
        expiresAt: null,
      },
    });
    await prisma.bookingSeat.create({
      data: { bookingId: confirmedBooking.id, seatId: seats[1].id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
    });

    const confirmedRes = await handlers.expireBooking(confirmedBooking.id);
    expect(confirmedRes.expired).toBe(false);
    const afterConfirmed = await prisma.booking.findUniqueOrThrow({
      where: { id: confirmedBooking.id },
    });
    expect(afterConfirmed.status).toBe('CONFIRMED');
  });
});
