import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

const DEMO_EVENT_ID = '11111111-1111-4111-8111-111111111111';

const DEMO_USERS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'alice@ticketrush.dev',
    name: 'Alice',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'bob@ticketrush.dev',
    name: 'Bob',
    passwordHash: 'seeded-placeholder-hash',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'charlie@ticketrush.dev',
    name: 'Charlie',
    passwordHash: 'seeded-placeholder-hash',
  },
];

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

/**
 * Compute seat price in VND by row index (A=1,500,000 down to J=500,000).
 * @param {number} rowIndex
 * @returns {number}
 */
function priceForRow(rowIndex) {
  return 1500000 - Math.round((rowIndex * 1000000) / (ROWS.length - 1) / 100000) * 100000;
}

/**
 * Idempotent database seed: 3 demo users and 1 event ("Concert Demo") with 100 seats (A-J x 1-10).
 * @param {import('@prisma/client').PrismaClient} prisma
 */
export async function seed(prisma) {
  for (const user of DEMO_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name },
      create: user,
    });
  }

  await prisma.event.upsert({
    where: { id: DEMO_EVENT_ID },
    update: {
      name: 'Concert Demo',
      venue: 'TicketRush Arena',
    },
    create: {
      id: DEMO_EVENT_ID,
      name: 'Concert Demo',
      venue: 'TicketRush Arena',
      startsAt: new Date('2026-12-31T13:00:00.000Z'),
    },
  });

  const seats = [];
  for (let r = 0; r < ROWS.length; r += 1) {
    const row = ROWS[r];
    const price = priceForRow(r);
    for (let number = 1; number <= 10; number += 1) {
      seats.push({
        eventId: DEMO_EVENT_ID,
        label: `${row}${number}`,
        row,
        number,
        price,
      });
    }
  }

  await prisma.seat.createMany({
    data: seats,
    skipDuplicates: true,
  });
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const prisma = new PrismaClient();
  seed(prisma)
    .then(async () => {
      await prisma.$disconnect();
    })
    .catch(async (err) => {
      console.error(err);
      await prisma.$disconnect();
      process.exit(1);
    });
}
