import { AppError } from '../../lib/errors.js';

/**
 * @typedef {'AVAILABLE' | 'HELD' | 'SOLD'} SeatStatus
 */

/**
 * Create EventsService with injected Prisma and Redis dependencies.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {import('ioredis').default} deps.redis
 */
export function createEventsService({ prisma, redis }) {
  return {
    /**
     * List all events ordered by start time.
     */
    async listEvents() {
      return prisma.event.findMany({
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          name: true,
          venue: true,
          startsAt: true,
          createdAt: true,
        },
      });
    },

    /**
     * Get a single event by ID.
     * @param {string} eventId
     */
    async getEventById(eventId) {
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: {
          id: true,
          name: true,
          venue: true,
          startsAt: true,
          createdAt: true,
        },
      });
      if (!event) {
        throw new AppError('NOT_FOUND', 404, 'Event not found');
      }
      return event;
    },

    /**
     * Get all seats for an event with computed status (SOLD | HELD | AVAILABLE).
     * Uses a single DB query and a single Redis MGET.
     * @param {string} eventId
     */
    async getEventSeats(eventId) {
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        select: { id: true },
      });
      if (!event) {
        throw new AppError('NOT_FOUND', 404, 'Event not found');
      }

      const seats = await prisma.seat.findMany({
        where: { eventId },
        orderBy: [{ row: 'asc' }, { number: 'asc' }],
        select: {
          id: true,
          label: true,
          row: true,
          number: true,
          price: true,
          bookingSeats: {
            where: {
              isActive: true,
              booking: { status: 'CONFIRMED' },
            },
            select: { id: true },
            take: 1,
          },
        },
      });

      if (seats.length === 0) {
        return [];
      }

      const holdKeys = seats.map((s) => `hold:${eventId}:${s.id}`);
      const holdValues = await redis.mget(...holdKeys);

      return seats.map((seat, idx) => {
        let status = 'AVAILABLE';
        if (seat.bookingSeats.length > 0) {
          status = 'SOLD';
        } else if (holdValues[idx] !== null) {
          status = 'HELD';
        }

        return {
          id: seat.id,
          label: seat.label,
          row: seat.row,
          number: seat.number,
          price: seat.price,
          status,
        };
      });
    },
  };
}
