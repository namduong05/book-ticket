import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { createExpiryHandlers } from '../src/modules/bookings/expiry.worker.js';
import { buildHoldKey, createSeatHoldService } from '../src/modules/bookings/seat-hold.service.js';
import { createPaymentService } from '../src/modules/payments/payment.service.js';
import { findBookableShowtime, resetDb } from './helpers.js';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

describe('POST /api/bookings/:id/pay (idempotent payment)', () => {
  const app = createApp({ prisma, redis });
  const seatHoldService = createSeatHoldService({ redis });
  const paymentService = createPaymentService({ prisma, seatHoldService });
  const expiryHandlers = createExpiryHandlers({ prisma, seatHoldService });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  async function createPendingBooking(user, showtime, seat) {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${signToken(user)}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(res.status).toBe(201);
    return res.body;
  }

  it('replays the same response and creates only 1 Payment when called twice with same Idempotency-Key', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const booking = await createPendingBooking(user, showtime, seat);

    const key = randomUUID();
    const token = signToken(user);

    const res1 = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({});

    const res2 = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', key)
      .send({});

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body.payment.id).toBe(res2.body.payment.id);
    expect(res1.body.booking.status).toBe('CONFIRMED');
    expect(await prisma.payment.count({ where: { bookingId: booking.id } })).toBe(1);
  });

  it('returns 1 x 200 and 1 x 409 ALREADY_PAID for two concurrent requests with different keys', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const booking = await createPendingBooking(user, showtime, seat);
    const token = signToken(user);

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/bookings/${booking.id}/pay`)
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', randomUUID())
        .send({}),
      request(app)
        .post(`/api/bookings/${booking.id}/pay`)
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', randomUUID())
        .send({}),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    const conflict = r1.status === 409 ? r1 : r2;
    expect(conflict.body.error.code).toBe('ALREADY_PAID');
  });

  it('returns 400 when Idempotency-Key header is missing', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const booking = await createPendingBooking(user, showtime, seat);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${signToken(user)}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('returns 402 on simulate=fail, keeps booking PENDING, and succeeds on retry with a new key', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const booking = await createPendingBooking(user, showtime, seat);
    const token = signToken(user);

    const failRes = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ simulate: 'fail' });

    expect(failRes.status).toBe(402);
    expect(failRes.body.error.code).toBe('PAYMENT_FAILED');

    const stillPending = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stillPending.status).toBe('PENDING');

    const okRes = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ simulate: 'success' });

    expect(okRes.status).toBe(200);
    expect(okRes.body.booking.status).toBe('CONFIRMED');
  });

  it('returns 410 BOOKING_EXPIRED and releases seat when paying after expiresAt', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const booking = await createPendingBooking(user, showtime, seat);

    await prisma.booking.update({
      where: { id: booking.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${signToken(user)}`)
      .set('Idempotency-Key', randomUUID())
      .send({});

    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('BOOKING_EXPIRED');

    const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(updated.status).toBe('EXPIRED');
    expect(await redis.get(buildHoldKey(showtime.id, seat.id))).toBeNull();
  });

  it('returns 403 when another user attempts to pay for a booking', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const users = await prisma.user.findMany();
    const booking = await createPendingBooking(users[0], showtime, seat);

    const res = await request(app)
      .post(`/api/bookings/${booking.id}/pay`)
      .set('Authorization', `Bearer ${signToken(users[1])}`)
      .set('Idempotency-Key', randomUUID())
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it(
    'stays consistent across 20 concurrent payBooking vs expireBooking races',
    async () => {
    const showtime = await findBookableShowtime();
    const seats = await prisma.seat.findMany({ where: { hallId: showtime.hallId }, take: 20 });
    const user = await prisma.user.findFirstOrThrow();

    for (let i = 0; i < 20; i += 1) {
      const seat = seats[i];
      const bookingId = randomUUID();
      await prisma.booking.create({
        data: {
          id: bookingId,
          userId: user.id,
          showtimeId: showtime.id,
          status: 'PENDING',
          totalAmount: showtime.basePrice,
          expiresAt: new Date(Date.now() + 20),
          bookingSeats: {
            create: { seatId: seat.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true },
          },
        },
      });

      await Promise.allSettled([
        paymentService.payBooking({
          bookingId,
          userId: user.id,
          idempotencyKey: randomUUID(),
          simulate: 'success',
        }),
        expiryHandlers.expireBooking(bookingId),
      ]);

      const finalBooking = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
      expect(['CONFIRMED', 'EXPIRED']).toContain(finalBooking.status);

      const activeSeats = await prisma.bookingSeat.count({
        where: { bookingId, isActive: true },
      });
      if (finalBooking.status === 'CONFIRMED') {
        expect(activeSeats).toBe(1);
      } else {
        expect(activeSeats).toBe(0);
      }
    }
  },
  15_000
  );
});
