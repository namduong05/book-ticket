import { Prisma, PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { fetchPopularTmdbMovieIds, fetchTmdbMovie } from '../src/modules/admin/tmdb.js';
import { invalidateMovieCache } from '../src/modules/catalog/movie-cache.js';
import { legacyMovieSeed } from './seed.js';

const target = 50;
const minute = 60_000;
const day = 24 * 60 * minute;

async function loadCatalog(now) {
  const movies = new Map();
  const visited = new Set();
  for (let page = 1; page <= 12 && movies.size < target; page += 1) {
    const ids = (await fetchPopularTmdbMovieIds(page)).filter((id) => !visited.has(id));
    for (let offset = 0; offset < ids.length && movies.size < target; offset += 5) {
      const batch = await Promise.all(ids.slice(offset, offset + 5).map(async (id) => {
        visited.add(id);
        try {
          return [id, await fetchTmdbMovie(id)];
        } catch (error) {
          if (error.code !== 'TMDB_NOT_FOUND') throw error;
          return [id, null];
        }
      }));

      for (const [tmdbId, detail] of batch) {
        if (!detail) continue;
        const { ratingSuggestion, ...movie } = detail;
        const ageRating = ratingSuggestion?.ageRating;
        if (!ageRating || !movie.title || !movie.synopsis || !movie.posterUrl ||
            !movie.trailerUrl || !movie.durationMin || !movie.releaseDate ||
            movie.releaseDate > now) continue;
        movies.set(tmdbId, { ...movie, tmdbId, ageRating });
        if (movies.size === target) break;
      }
    }
  }
  if (movies.size !== target) {
    throw new Error(`Chỉ tìm được ${movies.size}/${target} phim đủ dữ liệu trên TMDB.`);
  }
  return [...movies.values()];
}

async function replaceCatalog(tx, catalog, now) {
  const { movieSlugs, demoEmails, reviewComments, cinemaSlugs } = legacyMovieSeed();
  const legacy = { tmdbId: null, slug: { in: movieSlugs }, posterUrl: { startsWith: '/seed/' } };
  const demoBookings = await tx.booking.deleteMany({
    where: {
      status: 'CONFIRMED',
      expiresAt: null,
      payments: { none: {} },
      user: { email: { in: demoEmails } },
      showtime: { movie: legacy },
      review: { content: { in: reviewComments }, title: { in: ['Rất đáng xem!', 'Trải nghiệm ổn'] } },
    },
  });
  const removedMovies = await tx.movie.deleteMany({
    where: {
      ...legacy,
      showtimes: { none: { bookings: { some: {} } } },
      reviews: { none: {} },
    },
  });
  const removedShowtimes = await tx.showtime.deleteMany({
    where: { movie: legacy, bookings: { none: {} } },
  });
  const movies = [];
  for (const [index, movie] of catalog.entries()) {
    movies.push(await tx.movie.upsert({
      where: { tmdbId: movie.tmdbId },
      update: {},
      create: { ...movie, slug: `tmdb-${movie.tmdbId}`, isFeatured: index < 5 },
      select: { id: true, durationMin: true },
    }));
  }

  const halls = await tx.hall.findMany({
    where: { cinema: { slug: { in: cinemaSlugs } }, seats: { some: {} } },
    orderBy: { id: 'asc' },
    include: {
      showtimes: {
        where: { endsAt: { gt: now } },
        select: { movieId: true, startsAt: true, endsAt: true, status: true },
      },
    },
  });
  if (!halls.length) throw new Error('Cơ sở dữ liệu local chưa có phòng chiếu mẫu để tạo suất.');
  const scheduled = new Set(halls.flatMap(({ showtimes }) => showtimes
    .filter(({ startsAt, status }) => startsAt > now && status === 'SCHEDULED')
    .map(({ movieId }) => movieId)));
  const newShowtimes = [];
  const firstDay = Math.floor((now.getTime() + 7 * 60 * minute) / day) * day + day;
  const remaining = movies.filter(({ id }) => !scheduled.has(id));

  for (let offset = 0; offset < 14 && remaining.length; offset += 1) {
    const morning = firstDay + offset * day + 2 * 60 * minute;
    for (const hall of halls) {
      let start = morning;
      while (remaining.length) {
        const movie = remaining[0];
        const end = start + (movie.durationMin + 15) * minute;
        if (end > morning + 14 * 60 * minute) break;
        const conflict = hall.showtimes.find(({ startsAt, endsAt }) =>
          start < endsAt.getTime() && end > startsAt.getTime());
        if (conflict) {
          start = conflict.endsAt.getTime() + 20 * minute;
          continue;
        }
        newShowtimes.push({
          movieId: movie.id, hallId: hall.id, startsAt: new Date(start), endsAt: new Date(end),
          audio: 'Phụ đề Việt', basePrice: 85000,
        });
        remaining.shift();
        start = end + 20 * minute;
      }
    }
  }
  if (remaining.length) throw new Error('Không đủ khung giờ trống để seed suất cho toàn bộ phim.');
  const showtimes = await tx.showtime.createMany({ data: newShowtimes });
  return { demoBookings: demoBookings.count, removedMovies: removedMovies.count, removedShowtimes: removedShowtimes.count, showtimes: showtimes.count };
}

const url = new URL(process.env.DATABASE_URL);
if (!['127.0.0.1', 'localhost'].includes(url.hostname) ||
    process.env.NODE_ENV === 'production' || url.pathname !== '/ticketrush') {
  throw new Error('Lệnh seed TMDB chỉ dành cho cơ sở dữ liệu phát triển ticketrush trên máy local.');
}

const now = new Date();
const prisma = new PrismaClient();
try {
  await prisma.$connect();
  const catalog = await loadCatalog(now);
  const result = await prisma.$transaction((tx) => replaceCatalog(tx, catalog, now), {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    timeout: 60_000,
  });
  if (process.env.REDIS_URL) {
    const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1 });
    try {
      await invalidateMovieCache(redis);
    } finally {
      redis.disconnect();
    }
  }
  console.log({ tmdbMovies: catalog.length, ...result });
} finally {
  await prisma.$disconnect();
}
