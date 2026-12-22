import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../prisma/seed.js';
import { prisma } from '../src/lib/prisma.js';
import { seatPrice } from '../src/modules/bookings/pricing.js';
import { resetDb } from './helpers.js';

describe('Cinema schema, constraints, pricing and seed (C01)', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('computes seatPrice() accurately for STANDARD, VIP, and COUPLE with 1000 VND rounding', () => {
    expect(seatPrice(85500, 'STANDARD')).toBe(85000);
    expect(seatPrice(85500, 'VIP')).toBe(115000);
    expect(seatPrice(85500, 'COUPLE')).toBe(171000);
  });

  it('enforces showtime_no_overlap exclusion constraint and allows adjacent, different-hall, or CANCELLED showtimes', async () => {
    await seed(prisma);
    const movie = await prisma.movie.findFirstOrThrow();
    const halls = await prisma.hall.findMany({ take: 2 });
    const hall1 = halls[0];
    const hall2 = halls[1];

    const baseStart = new Date('2027-01-10T10:00:00.000Z');
    const baseEnd = new Date('2027-01-10T12:00:00.000Z');

    await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall1.id,
        startsAt: baseStart,
        endsAt: baseEnd,
        audio: 'Phụ đề Việt',
        basePrice: 90000,
        status: 'SCHEDULED',
      },
    });

    // Overlapping in same hall -> exclusion constraint error (23P01)
    await expect(
      prisma.showtime.create({
        data: {
          movieId: movie.id,
          hallId: hall1.id,
          startsAt: new Date('2027-01-10T11:00:00.000Z'),
          endsAt: new Date('2027-01-10T13:00:00.000Z'),
          audio: 'Phụ đề Việt',
          basePrice: 90000,
          status: 'SCHEDULED',
        },
      })
    ).rejects.toThrow(/showtime_no_overlap/);

    // Adjacent (startsAt == previous endsAt) in same hall -> allowed
    const adjacent = await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall1.id,
        startsAt: baseEnd,
        endsAt: new Date('2027-01-10T14:00:00.000Z'),
        audio: 'Phụ đề Việt',
        basePrice: 90000,
        status: 'SCHEDULED',
      },
    });
    expect(adjacent.id).toBeDefined();

    // Same time in different hall -> allowed
    const otherHall = await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall2.id,
        startsAt: baseStart,
        endsAt: baseEnd,
        audio: 'Phụ đề Việt',
        basePrice: 90000,
        status: 'SCHEDULED',
      },
    });
    expect(otherHall.id).toBeDefined();

    // CANCELLED showtime does not block a new SCHEDULED showtime at the same time
    await prisma.showtime.update({
      where: { id: adjacent.id },
      data: { status: 'CANCELLED' },
    });
    const replacement = await prisma.showtime.create({
      data: {
        movieId: movie.id,
        hallId: hall1.id,
        startsAt: baseEnd,
        endsAt: new Date('2027-01-10T14:00:00.000Z'),
        audio: 'Phụ đề Việt',
        basePrice: 90000,
        status: 'SCHEDULED',
      },
    });
    expect(replacement.id).toBeDefined();
  });

  it('enforces partial unique on (showtimeId, seatId) while allowing same seatId across different showtimes', async () => {
    await seed(prisma);
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const hall = await prisma.hall.findFirstOrThrow({ include: { seats: { take: 1 } } });
    const seat = hall.seats[0];
    const showtimes = await prisma.showtime.findMany({
      where: { hallId: hall.id, bookingSeats: { none: { seatId: seat.id, isActive: true } } },
      take: 2,
    });

    const b1 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtimes[0].id,
        status: 'PENDING',
        totalAmount: 90000,
      },
    });
    const b2 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtimes[0].id,
        status: 'PENDING',
        totalAmount: 90000,
      },
    });
    const b3 = await prisma.booking.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        showtimeId: showtimes[1].id,
        status: 'PENDING',
        totalAmount: 90000,
      },
    });

    await prisma.bookingSeat.create({
      data: { bookingId: b1.id, showtimeId: showtimes[0].id, seatId: seat.id, price: 90000, isActive: true },
    });

    // Same (showtimeId, seatId) active -> P2002
    await expect(
      prisma.bookingSeat.create({
        data: { bookingId: b2.id, showtimeId: showtimes[0].id, seatId: seat.id, price: 90000, isActive: true },
      })
    ).rejects.toMatchObject({ code: 'P2002' });

    // Same seatId in a DIFFERENT showtimeId -> allowed
    const otherShowtimeSeat = await prisma.bookingSeat.create({
      data: { bookingId: b3.id, showtimeId: showtimes[1].id, seatId: seat.id, price: 90000, isActive: true },
    });
    expect(otherShowtimeSeat.isActive).toBe(true);
  });

  it('blocks review rating 0 and 6 via CHECK constraint', async () => {
    await seed(prisma);
    const user = await prisma.user.findFirstOrThrow({ where: { role: 'USER' } });
    const showtime = await prisma.showtime.findFirstOrThrow();
    const movie = await prisma.movie.findUniqueOrThrow({ where: { id: showtime.movieId } });

    const b1 = await prisma.booking.create({
      data: { id: randomUUID(), userId: user.id, showtimeId: showtime.id, status: 'CONFIRMED', totalAmount: 90000 },
    });
    const b2 = await prisma.booking.create({
      data: { id: randomUUID(), userId: user.id, showtimeId: showtime.id, status: 'CONFIRMED', totalAmount: 90000 },
    });

    await expect(
      prisma.review.create({
        data: { userId: user.id, movieId: movie.id, bookingId: b1.id, rating: 0, content: 'Bad rating 0' },
      })
    ).rejects.toThrow(/review_rating_range/);

    await expect(
      prisma.review.create({
        data: { userId: user.id, movieId: movie.id, bookingId: b2.id, rating: 6, content: 'Bad rating 6' },
      })
    ).rejects.toThrow(/review_rating_range/);
  });

  it('refreshes demo schedules while retaining every booking and its screening', async () => {
    await seed(prisma);
    const previous = await prisma.showtime.findMany({ select: { id: true } });
    const bookings = await prisma.booking.findMany({ select: { id: true, showtimeId: true } });
    expect(bookings.length).toBeGreaterThan(0);

    await seed(prisma, { refreshShowtimes: true });

    const current = await prisma.showtime.findMany({ select: { id: true } });
    const priorIds = new Set(previous.map(({ id }) => id));
    const currentIds = new Set(current.map(({ id }) => id));
    expect(current.some(({ id }) => !priorIds.has(id))).toBe(true);
    expect(bookings.every(({ showtimeId }) => currentIds.has(showtimeId))).toBe(true);
    expect(await prisma.booking.count()).toBe(bookings.length);
  });

  it('seeds rich cinema data idempotently with expected hall seat counts', async () => {
    await seed(prisma);
    await seed(prisma);

    const [cityCount, cinemaCount, movieCount, userCount] = await Promise.all([
      prisma.city.count(),
      prisma.cinema.count(),
      prisma.movie.count(),
      prisma.user.count(),
    ]);

    expect(cityCount).toBe(2);
    expect(cinemaCount).toBe(4);
    expect(movieCount).toBe(12);
    expect(userCount).toBe(5);

    const halls = await prisma.hall.findMany({ include: { _count: { select: { seats: true } } } });
    for (const hall of halls) {
      const expectedSeats = (hall.rowCount - 1) * hall.colCount + Math.floor(hall.colCount / 2);
      expect(hall._count.seats).toBe(expectedSeats);
    }
  });
});
