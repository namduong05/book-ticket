import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { Server } from 'socket.io';
import { z } from 'zod';
import { env } from '../../config/env.js';

const roomPayloadSchema = z.object({
  showtimeId: z.string().uuid(),
});

/**
 * Build Socket.IO room name for a showtime.
 * @param {string} showtimeId
 * @returns {string}
 */
export function showtimeRoom(showtimeId) {
  return `showtime:${showtimeId}`;
}

/**
 * Attach Socket.IO server to an HTTP server with Redis pub/sub adapter.
 * @param {import('node:http').Server} httpServer
 * @param {object} [opts]
 * @param {string} [opts.redisUrl]
 * @param {string} [opts.corsOrigin]
 */
export function attachSocketServer(
  httpServer,
  { redisUrl = env.REDIS_URL, corsOrigin = env.CORS_ORIGIN } = {}
) {
  const pubClient = new Redis(redisUrl);
  const subClient = pubClient.duplicate();

  const io = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  io.adapter(createAdapter(pubClient, subClient));

  io.on('connection', (socket) => {
    socket.on('showtime:join', (payload) => {
      const parsed = roomPayloadSchema.safeParse(payload);
      if (parsed.success) {
        socket.join(showtimeRoom(parsed.data.showtimeId));
      }
    });

    socket.on('showtime:leave', (payload) => {
      const parsed = roomPayloadSchema.safeParse(payload);
      if (parsed.success) {
        socket.leave(showtimeRoom(parsed.data.showtimeId));
      }
    });
  });

  return {
    io,
    pubClient,
    subClient,
    async close() {
      await io.close();
      await Promise.allSettled([pubClient.quit(), subClient.quit()]);
    },
  };
}
