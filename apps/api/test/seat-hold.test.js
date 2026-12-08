import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { redis } from '../src/lib/redis.js';
import { buildHoldKey, createSeatHoldService } from '../src/modules/bookings/seat-hold.service.js';

describe('SeatHoldService (Redis Lua)', () => {
  const seatHoldService = createSeatHoldService({ redis });

  it('allows exactly 1 winner out of 200 concurrent holdSeats calls for the same seat', async () => {
    const eventId = randomUUID();
    const seatId = randomUUID();
    const bookingIds = Array.from({ length: 200 }, () => randomUUID());

    const results = await Promise.all(
      bookingIds.map((bookingId) => seatHoldService.holdSeats(eventId, [seatId], bookingId, 30))
    );

    const winners = results.filter((ok) => ok === true);
    expect(winners).toHaveLength(1);
  });

  it('is all-or-nothing when two requests overlap on [s1,s2] and [s2,s3]', async () => {
    const eventId = randomUUID();
    const s1 = randomUUID();
    const s2 = randomUUID();
    const s3 = randomUUID();
    const bookingA = randomUUID();
    const bookingB = randomUUID();

    const [resA, resB] = await Promise.all([
      seatHoldService.holdSeats(eventId, [s1, s2], bookingA, 30),
      seatHoldService.holdSeats(eventId, [s2, s3], bookingB, 30),
    ]);

    expect(resA !== resB).toBe(true);

    const [val1, val2, val3] = await redis.mget(
      buildHoldKey(eventId, s1),
      buildHoldKey(eventId, s2),
      buildHoldKey(eventId, s3)
    );

    if (resA) {
      expect(val1).toBe(bookingA);
      expect(val2).toBe(bookingA);
      expect(val3).toBeNull();
    } else {
      expect(val1).toBeNull();
      expect(val2).toBe(bookingB);
      expect(val3).toBe(bookingB);
    }
  });

  it('expires hold keys automatically after TTL', async () => {
    const eventId = randomUUID();
    const seatId = randomUUID();
    const bookingId = randomUUID();

    const ok = await seatHoldService.holdSeats(eventId, [seatId], bookingId, 1);
    expect(ok).toBe(true);
    expect(await redis.get(buildHoldKey(eventId, seatId))).toBe(bookingId);

    await new Promise((resolve) => setTimeout(resolve, 1200));

    expect(await redis.get(buildHoldKey(eventId, seatId))).toBeNull();
  });

  it('does not release keys owned by another bookingId', async () => {
    const eventId = randomUUID();
    const seatId = randomUUID();
    const ownerBookingId = randomUUID();
    const otherBookingId = randomUUID();

    await seatHoldService.holdSeats(eventId, [seatId], ownerBookingId, 30);
    await seatHoldService.releaseSeats(eventId, [seatId], otherBookingId);

    expect(await redis.get(buildHoldKey(eventId, seatId))).toBe(ownerBookingId);

    await seatHoldService.releaseSeats(eventId, [seatId], ownerBookingId);
    expect(await redis.get(buildHoldKey(eventId, seatId))).toBeNull();
  });
});
