import { prisma } from '../src/lib/prisma.js';

/**
 * Truncate all application tables in Postgres test database.
 */
export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "MovieDailyStat", "Review", "Payment", "BookingSeat", "Booking", "Showtime", "Seat", "Hall", "Cinema", "City", "Movie", "User" RESTART IDENTITY CASCADE'
  );
}

export function findBookableShowtime() {
  return prisma.showtime.findFirstOrThrow({
    where: { status: 'SCHEDULED', startsAt: { gt: new Date(Date.now() + 60 * 60_000) } },
    orderBy: { startsAt: 'asc' },
  });
}
