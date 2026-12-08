const HOLD_SEATS_LUA = `
for i = 1, #KEYS do
  if redis.call('EXISTS', KEYS[i]) == 1 then return 0 end
end
for i = 1, #KEYS do
  redis.call('SET', KEYS[i], ARGV[1], 'EX', ARGV[2])
end
return 1
`;

const RELEASE_SEATS_LUA = `
for i = 1, #KEYS do
  if redis.call('GET', KEYS[i]) == ARGV[1] then redis.call('DEL', KEYS[i]) end
end
return 1
`;

/**
 * Build Redis hold key for an event seat.
 * @param {string} eventId
 * @param {string} seatId
 * @returns {string}
 */
export function buildHoldKey(eventId, seatId) {
  return `hold:${eventId}:${seatId}`;
}

/**
 * Create SeatHoldService using atomic Redis Lua scripts.
 * @param {object} deps
 * @param {import('ioredis').default} deps.redis
 */
export function createSeatHoldService({ redis }) {
  if (typeof redis.holdSeatsLua !== 'function') {
    redis.defineCommand('holdSeatsLua', {
      lua: HOLD_SEATS_LUA,
    });
  }
  if (typeof redis.releaseSeatsLua !== 'function') {
    redis.defineCommand('releaseSeatsLua', {
      lua: RELEASE_SEATS_LUA,
    });
  }

  return {
    /**
     * Atomically hold multiple seats (all-or-nothing) with a TTL in seconds.
     * @param {string} eventId
     * @param {string[]} seatIds
     * @param {string} bookingId
     * @param {number} ttlSeconds
     * @returns {Promise<boolean>}
     */
    async holdSeats(eventId, seatIds, bookingId, ttlSeconds) {
      if (seatIds.length === 0) return true;
      const keys = seatIds.map((seatId) => buildHoldKey(eventId, seatId));
      const result = await redis.holdSeatsLua(keys.length, ...keys, bookingId, String(ttlSeconds));
      return result === 1;
    },

    /**
     * Release held seats only if they are still owned by bookingId.
     * @param {string} eventId
     * @param {string[]} seatIds
     * @param {string} bookingId
     * @returns {Promise<void>}
     */
    async releaseSeats(eventId, seatIds, bookingId) {
      if (seatIds.length === 0) return;
      const keys = seatIds.map((seatId) => buildHoldKey(eventId, seatId));
      await redis.releaseSeatsLua(keys.length, ...keys, bookingId);
    },
  };
}
