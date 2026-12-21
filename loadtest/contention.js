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

  const city = await prisma.city.create({ data: { name: runTag, slug: runTag } });
  const cinema = await prisma.cinema.create({
    data: {
      cityId: city.id,
      name: runTag,
      slug: runTag,
      address: 'Load test',
      district: '',
      phone: '',
      description: '',
      amenities: [],
      openingHours: '',
      imageUrl: '',
    },
  });
  const hall = await prisma.hall.create({
    data: {
      cinemaId: cinema.id,
      name: 'Load test',
      format: 'TWO_D',
      rowCount: 10,
      colCount: 10,
    },
  });
  const movie = await prisma.movie.create({
    data: {
      slug: runTag,
      title: 'Load test',
      synopsis: '',
      durationMin: 100,
      genres: [],
      ageRating: 'P',
      releaseDate: new Date(),
      language: 'vi',
      director: '',
      cast: [],
      posterUrl: '',
      backdropUrl: '',
    },
  });
  const start = Date.now() + 86400_000;
  const showtimes = await Promise.all(
    [0, 1].map((index) =>
      prisma.showtime.create({
        data: {
          movieId: movie.id,
          hallId: hall.id,
          startsAt: new Date(start + index * 7200_000),
          endsAt: new Date(start + index * 7200_000 + 6900_000),
          basePrice: 90000,
          audio: 'Test',
        },
      })
    )
  );

  const seats = [];
  for (let r = 0; r < 10; r += 1) {
    const row = String.fromCharCode(65 + r);
    for (let n = 1; n <= 10; n += 1) {
      seats.push({
        id: randomUUID(),
        hallId: hall.id,
        label: `${row}${n}`,
        row,
        number: n,
      });
    }
  }
  await prisma.seat.createMany({ data: seats });

  const tokens = users.map((u) =>
    jwt.sign({ sub: u.id, email: u.email, name: u.name }, env.JWT_ACCESS_SECRET, {
      expiresIn: '15m',
    })
  );

  return { showtimes, seats, tokens };
}

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 128 });

function postBooking(port, token, showtimeId, seatIds) {
  const payload = JSON.stringify({ showtimeId, seatIds });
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

async function runScenarioA(baseUrl, tokens, showtimeId, seatId) {
  const start = performance.now();
  const results = await Promise.all(
    Array.from({ length: SCENARIO_A_REQUESTS }, (_, idx) =>
      postBooking(baseUrl, tokens[idx % tokens.length], showtimeId, [seatId])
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

async function runScenarioB(baseUrl, tokens, showtimeId, seats) {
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
        showtimeId,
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

async function verifyInvariants(showtimeId) {
  const duplicateActiveSeats = await prisma.$queryRaw`
    SELECT bs."seatId", COUNT(*)::int AS cnt
    FROM "BookingSeat" bs
    JOIN "Booking" b ON b.id = bs."bookingId"
    WHERE b."showtimeId" = ${showtimeId}::uuid AND bs."isActive" = true
    GROUP BY bs."seatId"
    HAVING COUNT(*) > 1
  `;

  const activeSeatCount = await prisma.bookingSeat.count({
    where: {
      isActive: true,
      booking: { showtimeId },
    },
  });

  const activeBookingSeatCount = await prisma.bookingSeat.count({
    where: {
      booking: {
        showtimeId,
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
  await new Promise((resolve) =>
    server.listen({ port: 0, host: '127.0.0.1', backlog: 2048 }, resolve)
  );
  const { port } = server.address();

  const runTag = randomUUID().slice(0, 8);
  let data;

  try {
    data = await seedLoadtestData(runTag);
    const [{ id: showtimeId }, { id: otherShowtimeId }] = data.showtimes;

    const scenarioA = await runScenarioA(port, data.tokens, showtimeId, data.seats[0].id);
    const invA = await verifyInvariants(showtimeId);

    // Reset Scenario A booking before Scenario B
    await prisma.booking.deleteMany({ where: { showtimeId } });
    await redis.del(`hold:${showtimeId}:${data.seats[0].id}`);

    const scenarioB = await runScenarioB(port, data.tokens, showtimeId, data.seats);
    const invB = await verifyInvariants(showtimeId);

    await prisma.booking.deleteMany({ where: { showtimeId } });
    await redis.del(...data.seats.map(({ id }) => `hold:${showtimeId}:${id}`));
    const scenarioC = await Promise.all(
      [showtimeId, otherShowtimeId].map((id) =>
        runScenarioA(port, data.tokens, id, data.seats[0].id)
      )
    );
    const invariantsC = await Promise.all([showtimeId, otherShowtimeId].map(verifyInvariants));

    const output = {
      scenarioA,
      invariantsA: invA,
      scenarioB,
      invariantsB: invB,
      scenarioC,
      invariantsC,
    };
    console.log(JSON.stringify(output, null, 2));

    if (
      scenarioA.created !== 1 ||
      scenarioA.other ||
      scenarioB.other ||
      !invA.ok ||
      !invB.ok ||
      !invariantsC.every(({ ok }) => ok) ||
      !scenarioC.every(({ created, other }) => created === 1 && other === 0)
    ) {
      process.exitCode = 1;
    }
  } finally {
    if (data) {
      const holdKeys = data.showtimes.flatMap(({ id: showtimeId }) =>
        data.seats.map(({ id }) => `hold:${showtimeId}:${id}`)
      );
      await redis.del(...holdKeys);
    }
    await prisma.city.deleteMany({ where: { slug: runTag } });
    await prisma.movie.deleteMany({ where: { slug: runTag } });
    await prisma.user.deleteMany({ where: { email: { startsWith: `loadtest-${runTag}-` } } });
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
