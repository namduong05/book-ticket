import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { prisma } from '../src/lib/prisma.js';
import { resetDb } from './helpers.js';

describe('Database schema, partial unique index and seed', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('rejects two active BookingSeat rows for the same seatId', async () => {
    await seed(prisma);
    const user = await prisma.user.findFirstOrThrow();
    const event = await prisma.event.findFirstOrThrow();
    const seat = await prisma.seat.findFirstOrThrow({ where: { eventId: event.id } });

    const booking1 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        eventId: event.id,
        status: 'PENDING',
        totalAmount: seat.price,
      },
    });
    const booking2 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        eventId: event.id,
        status: 'PENDING',
        totalAmount: seat.price,
      },
    });

    await prisma.bookingSeat.create({
      data: { bookingId: booking1.id, seatId: seat.id, isActive: true },
    });

    await expect(
      prisma.bookingSeat.create({
        data: { bookingId: booking2.id, seatId: seat.id, isActive: true },
      })
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows one active and one inactive BookingSeat for the same seatId', async () => {
    await seed(prisma);
    const user = await prisma.user.findFirstOrThrow();
    const event = await prisma.event.findFirstOrThrow();
    const seat = await prisma.seat.findFirstOrThrow({ where: { eventId: event.id } });

    const booking1 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        eventId: event.id,
        status: 'EXPIRED',
        totalAmount: seat.price,
      },
    });
    const booking2 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        eventId: event.id,
        status: 'PENDING',
        totalAmount: seat.price,
      },
    });

    await prisma.bookingSeat.create({
      data: { bookingId: booking1.id, seatId: seat.id, isActive: false },
    });
    const activeRow = await prisma.bookingSeat.create({
      data: { bookingId: booking2.id, seatId: seat.id, isActive: true },
    });

    expect(activeRow.isActive).toBe(true);
  });

  it('seed is idempotent when executed twice', async () => {
    await seed(prisma);
    await seed(prisma);

    const [userCount, eventCount, seatCount] = await Promise.all([
      prisma.user.count(),
      prisma.event.count(),
      prisma.seat.count(),
    ]);

    expect(userCount).toBe(3);
    expect(eventCount).toBe(1);
    expect(seatCount).toBe(100);
  });
});
