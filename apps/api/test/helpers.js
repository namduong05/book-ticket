import { prisma } from '../src/lib/prisma.js';

/**
 * Truncate all application tables in Postgres test database.
 */
export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Payment", "BookingSeat", "Booking", "Seat", "Event", "User" RESTART IDENTITY CASCADE'
  );
}
