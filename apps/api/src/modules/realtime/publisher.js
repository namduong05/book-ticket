import { Emitter } from '@socket.io/redis-emitter';
import { showtimeRoom } from './socket.js';

/**
 * Create a realtime publisher backed by @socket.io/redis-emitter.
 * Works from both API servers and standalone worker processes.
 * @param {object} deps
 * @param {import('ioredis').default} deps.redis
 */
export function createRealtimePublisher({ redis }) {
  const emitter = new Emitter(redis);

  return {
    /**
     * Broadcast seat status update to all clients in the showtime room.
     * @param {string} showtimeId
     * @param {string[]} seatIds
     * @param {'AVAILABLE' | 'HELD' | 'SOLD'} status
     */
    async publishSeatUpdate(showtimeId, seatIds, status) {
      if (seatIds.length === 0) return;
      emitter.to(showtimeRoom(showtimeId)).emit('seats:update', {
        showtimeId,
        seatIds,
        status,
      });
    },
  };
}
