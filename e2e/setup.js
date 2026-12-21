import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';
import { seed } from '../apps/api/prisma/seed.js';

export default async function setup() {
  const database = new URL(process.env.DATABASE_URL);
  if (
    !['localhost', '127.0.0.1'].includes(database.hostname) ||
    !database.pathname.endsWith('_test') ||
    new URL(process.env.REDIS_URL).pathname === '/0'
  ) {
    throw new Error('Playwright requires a local test database and a separate Redis database.');
  }
  execFileSync(
    process.execPath,
    [
      'node_modules/prisma/build/index.js',
      'migrate',
      'deploy',
      '--schema',
      'apps/api/prisma/schema.prisma',
    ],
    { stdio: 'inherit' }
  );
  const prisma = new PrismaClient();
  try {
    await seed(prisma);
  } finally {
    await prisma.$disconnect();
  }
}
