import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { io as createClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { prisma } from '../src/lib/prisma.js';
import { redis } from '../src/lib/redis.js';
import { createExpiryHandlers } from '../src/modules/bookings/expiry.worker.js';
import { createSeatHoldService } from '../src/modules/bookings/seat-hold.service.js';
import { createRealtimePublisher } from '../src/modules/realtime/publisher.js';
import { attachSocketServer, showtimeRoom } from '../src/modules/realtime/socket.js';
import { findBookableShowtime, resetDb } from './helpers.js';

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, name: user.name }, env.JWT_ACCESS_SECRET, {
    expiresIn: '15m',
  });
}

function waitForEvent(socket, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for ${eventName}`));
    }, timeoutMs);
    socket.once(eventName, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('Realtime Socket.IO + Redis adapter', () => {
  const realtimePublisher = createRealtimePublisher({ redis });
  const seatHoldService = createSeatHoldService({ redis });
  const expiryHandlers = createExpiryHandlers({ prisma, seatHoldService, realtimePublisher });

  let httpServer1;
  let socketHandle1;
  let port1;
  let app;

  beforeAll(async () => {
    app = createApp({ prisma, redis, realtimePublisher });
    httpServer1 = createServer(app);
    socketHandle1 = attachSocketServer(httpServer1);
    await new Promise((resolve) => {
      httpServer1.listen(0, () => {
        port1 = httpServer1.address().port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await socketHandle1.close();
    await new Promise((resolve) => httpServer1.close(resolve));
  });

  beforeEach(async () => {
    await resetDb();
    await seed(prisma);
  });

  it('broadcasts HELD on create, SOLD on pay, and AVAILABLE on expire only to joined event room', async () => {
    const showtime = await findBookableShowtime();
    const seat = await prisma.seat.findFirstOrThrow({ where: { hallId: showtime.hallId } });
    const user = await prisma.user.findFirstOrThrow();
    const token = signToken(user);

    const clientA = createClient(`http://localhost:${port1}`, { transports: ['websocket'] });
    const clientOther = createClient(`http://localhost:${port1}`, { transports: ['websocket'] });

    await Promise.all([
      waitForEvent(clientA, 'connect'),
      waitForEvent(clientOther, 'connect'),
    ]);

    const otherReceived = [];
    clientOther.on('seats:update', (msg) => otherReceived.push(msg));

    clientA.emit('showtime:join', { showtimeId: showtime.id });
    clientOther.emit('showtime:join', { showtimeId: randomUUID() });
    await new Promise((r) => setTimeout(r, 100));

    // 1. Create booking -> HELD
    const heldPromise = waitForEvent(clientA, 'seats:update');
    const createRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({ showtimeId: showtime.id, seatIds: [seat.id] });
    expect(createRes.status).toBe(201);
    const heldPayload = await heldPromise;
    expect(heldPayload).toEqual({
      showtimeId: showtime.id,
      seatIds: [seat.id],
      status: 'HELD',
    });

    // 2. Pay booking -> SOLD
    const soldPromise = waitForEvent(clientA, 'seats:update');
    const payRes = await request(app)
      .post(`/api/bookings/${createRes.body.id}/pay`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({});
    expect(payRes.status).toBe(200);
    const soldPayload = await soldPromise;
    expect(soldPayload).toEqual({
      showtimeId: showtime.id,
      seatIds: [seat.id],
      status: 'SOLD',
    });

    // 3. Expire another booking -> AVAILABLE
    const seat2 = await prisma.seat.findFirstOrThrow({
      where: { hallId: showtime.hallId, id: { not: seat.id } },
    });
    const booking2Id = randomUUID();
    await prisma.booking.create({
      data: {
        id: booking2Id,
        userId: user.id,
        showtimeId: showtime.id,
        status: 'PENDING',
        totalAmount: showtime.basePrice,
        expiresAt: new Date(Date.now() - 1000),
        bookingSeats: { create: { seatId: seat2.id, showtimeId: showtime.id, price: showtime.basePrice, isActive: true } },
      },
    });

    const availPromise = waitForEvent(clientA, 'seats:update');
    await expiryHandlers.expireBooking(booking2Id);
    const availPayload = await availPromise;
    expect(availPayload).toEqual({
      showtimeId: showtime.id,
      seatIds: [seat2.id],
      status: 'AVAILABLE',
    });

    expect(otherReceived).toHaveLength(0);

    clientA.disconnect();
    clientOther.disconnect();
  });

  it('delivers events across two separate Socket.IO instances via Redis adapter', async () => {
    const httpServer2 = createServer();
    const socketHandle2 = attachSocketServer(httpServer2);
    await new Promise((resolve) => httpServer2.listen(0, resolve));

    const showtimeId = randomUUID();
    const seatId = randomUUID();
    const clientOn1 = createClient(`http://localhost:${port1}`, { transports: ['websocket'] });
    await waitForEvent(clientOn1, 'connect');

    clientOn1.emit('showtime:join', { showtimeId });
    await new Promise((r) => setTimeout(r, 100));

    const receivedPromise = waitForEvent(clientOn1, 'seats:update');
    socketHandle2.io.to(showtimeRoom(showtimeId)).emit('seats:update', {
      showtimeId,
      seatIds: [seatId],
      status: 'HELD',
    });

    const payload = await receivedPromise;
    expect(payload).toEqual({
      showtimeId,
      seatIds: [seatId],
      status: 'HELD',
    });

    clientOn1.disconnect();
    await socketHandle2.close();
    await new Promise((resolve) => httpServer2.close(resolve));
  });
});
