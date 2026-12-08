import { randomUUID } from 'node:crypto';
import http, { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { createApp } from '../apps/api/src/app.js';
import { env } from '../apps/api/src/config/env.js';
import { prisma } from '../apps/api/src/lib/prisma.js';
import { redis } from '../apps/api/src/lib/redis.js';

const NUM_USERS = 500;
const SCENARIO_A_REQUESTS = 500;
const SCENARIO_B_REQUESTS = 2000;
const SCENARIO_B_CONCURRENCY = 100;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarizeLatencies(latenciesMs, totalMs) {
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  return {
    throughputRps: Number(((latenciesMs.length / totalMs) * 1000).toFixed(1)),
    p50Ms: Number(percentile(sorted, 50).toFixed(1)),
    p95Ms: Number(percentile(sorted, 95).toFixed(1)),
    p99Ms: Number(percentile(sorted, 99).toFixed(1)),
    totalMs: Number(totalMs.toFixed(0)),
  };
}

async function seedLoadtestData(runTag) {
  const users = Array.from({ length: NUM_USERS }, (_, idx) => ({
    id: randomUUID(),
    email: `loadtest-${runTag}-${idx}@ticketrush.dev`,
    passwordHash: 'loadtest-not-used',
    name: `LoadUser ${idx}`,
  }));
  await prisma.user.createMany({ data: users });

  const event = await prisma.event.create({
    data: {
      id: randomUUID(),
      name: `Loadtest Event ${runTag}`,
      venue: 'Loadtest Arena',
      startsAt: new Date('2026-12-31T13:00:00.000Z'),
    },
  });

  const seats = [];
  for (let r = 0; r < 10; r += 1) {
    const row = String.fromCharCode(65 + r);
    for (let n = 1; n <= 10; n += 1) {
      seats.push({
        id: randomUUID(),
        eventId: event.id,
        label: `${row}${n}`,
        row,
        number: n,
        price: 500000,
      });
    }
  }
  await prisma.seat.createMany({ data: seats });

  const tokens = users.map((u) =>
    jwt.sign({ sub: u.id, email: u.email, name: u.name }, env.JWT_ACCESS_SECRET, {
      expiresIn: '15m',
    })
  );

  return { users, event, seats, tokens };
}

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 128 });

function postBooking(port, token, eventId, seatIds) {
  const payload = JSON.stringify({ eventId, seatIds });
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/bookings',
        method: 'POST',
        agent: httpAgent,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          Authorization: `Bearer ${token}`,
        },
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          resolve({ status: res.statusCode, elapsed: performance.now() - start });
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function runScenarioA(baseUrl, tokens, eventId, seatId) {
  const start = performance.now();
  const results = await Promise.all(
    Array.from({ length: SCENARIO_A_REQUESTS }, (_, idx) =>
      postBooking(baseUrl, tokens[idx % tokens.length], eventId, [seatId])
    )
  );
  const totalMs = performance.now() - start;

  const created = results.filter((r) => r.status === 201).length;
  const conflicts = results.filter((r) => r.status === 409).length;
  const other = results.length - created - conflicts;

  return {
    created,
    conflicts,
    other,
    ...summarizeLatencies(
      results.map((r) => r.elapsed),
      totalMs
    ),
  };
}

async function runScenarioB(baseUrl, tokens, eventId, seats) {
  const seatIdsAll = seats.map((s) => s.id);
  const results = [];
  let cursor = 0;

  const start = performance.now();
  async function worker() {
    while (cursor < SCENARIO_B_REQUESTS) {
      const idx = cursor;
      cursor += 1;
      const count = 1 + (idx % 3);
      const picked = new Set();
      while (picked.size < count) {
        picked.add(seatIdsAll[Math.floor(Math.random() * seatIdsAll.length)]);
      }
      const res = await postBooking(
        baseUrl,
        tokens[idx % tokens.length],
        eventId,
        Array.from(picked)
      );
      results.push(res);
    }
  }

  await Promise.all(Array.from({ length: SCENARIO_B_CONCURRENCY }, () => worker()));
  const totalMs = performance.now() - start;

  const created = results.filter((r) => r.status === 201).length;
  const conflicts = results.filter((r) => r.status === 409).length;
  const other = results.length - created - conflicts;

  return {
    created,
    conflicts,
    other,
    ...summarizeLatencies(
      results.map((r) => r.elapsed),
      totalMs
    ),
  };
}

async function verifyInvariants(eventId) {
  const duplicateActiveSeats = await prisma.$queryRaw`
    SELECT bs."seatId", COUNT(*)::int AS cnt
    FROM "BookingSeat" bs
    JOIN "Booking" b ON b.id = bs."bookingId"
    WHERE b."eventId" = ${eventId}::uuid AND bs."isActive" = true
    GROUP BY bs."seatId"
    HAVING COUNT(*) > 1
  `;

  const activeSeatCount = await prisma.bookingSeat.count({
    where: {
      isActive: true,
      booking: { eventId },
    },
  });

  const activeBookingSeatCount = await prisma.bookingSeat.count({
    where: {
      booking: {
        eventId,
        status: { in: ['PENDING', 'CONFIRMED'] },
      },
    },
  });

  return {
    duplicateCount: duplicateActiveSeats.length,
    activeSeatCount,
    activeBookingSeatCount,
    ok: duplicateActiveSeats.length === 0 && activeSeatCount === activeBookingSeatCount,
  };
}

async function main() {
  const app = createApp({ prisma, redis });
  const server = createServer(app);
  await new Promise((resolve) => server.listen({ port: 0, host: '127.0.0.1', backlog: 2048 }, resolve));
  const { port } = server.address();

  const runTag = randomUUID().slice(0, 8);
  let eventId;
  let userIds = [];

  try {
    const data = await seedLoadtestData(runTag);
    eventId = data.event.id;
    userIds = data.users.map((u) => u.id);

    const scenarioA = await runScenarioA(port, data.tokens, eventId, data.seats[0].id);
    const invA = await verifyInvariants(eventId);

    // Reset Scenario A booking before Scenario B
    await prisma.booking.deleteMany({ where: { eventId } });
    await redis.del(`hold:${eventId}:${data.seats[0].id}`);

    const scenarioB = await runScenarioB(port, data.tokens, eventId, data.seats);
    const invB = await verifyInvariants(eventId);

    const output = {
      scenarioA,
      invariantsA: invA,
      scenarioB,
      invariantsB: invB,
    };
    console.log(JSON.stringify(output, null, 2));

    if (scenarioA.created !== 1 || !invA.ok || !invB.ok) {
      process.exitCode = 1;
    }
  } finally {
    if (eventId) {
      await prisma.booking.deleteMany({ where: { eventId } });
      await prisma.event.deleteMany({ where: { id: eventId } });
    }
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await new Promise((resolve) => server.close(resolve));
    httpAgent.destroy();
    await redis.quit();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
