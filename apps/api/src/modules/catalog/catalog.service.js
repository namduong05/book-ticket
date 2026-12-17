import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';
import { seatPrice } from '../bookings/pricing.js';

/**
 * Get YYYY-MM-DD string in APP_TIMEZONE (default Asia/Ho_Chi_Minh).
 * @param {Date} [now]
 * @returns {string}
 */
export function todayDateStrVN(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Convert a YYYY-MM-DD date in Asia/Ho_Chi_Minh (+07:00) to UTC [start, end) Date objects.
 * @param {string} dateStr
 * @returns {{ start: Date, end: Date }}
 */
export function vnDateRangeUtc(dateStr) {
  const start = new Date(`${dateStr}T00:00:00.000+07:00`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

/**
 * Create CatalogService for cities, cinemas, movies, showtimes, and seats.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 * @param {import('ioredis').default} deps.redis
 */
export function createCatalogService({ prisma, redis }) {
  return {
    async listCities() {
      return prisma.city.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true },
      });
    },

    async listCinemas({ city } = {}) {
      const cinemas = await prisma.cinema.findMany({
        where: city ? { city: { slug: city } } : undefined,
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          district: true,
          phone: true,
          amenities: true,
          openingHours: true,
          imageUrl: true,
          city: { select: { id: true, name: true, slug: true } },
          halls: { select: { id: true, format: true } },
        },
      });

      return cinemas.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        address: c.address,
        district: c.district,
        phone: c.phone,
        amenities: c.amenities,
        openingHours: c.openingHours,
        imageUrl: c.imageUrl,
        city: c.city,
        hallCount: c.halls.length,
        formats: Array.from(new Set(c.halls.map((h) => h.format))),
      }));
    },

    async getCinemaBySlug(slug, { date } = {}) {
      const cinema = await prisma.cinema.findUnique({
        where: { slug },
        select: {
          id: true,
          name: true,
          slug: true,
          address: true,
          district: true,
          phone: true,
          description: true,
          amenities: true,
          openingHours: true,
          imageUrl: true,
          latitude: true,
          longitude: true,
          city: { select: { id: true, name: true, slug: true } },
          halls: {
            orderBy: { name: 'asc' },
            select: {
              id: true,
              name: true,
              format: true,
              _count: { select: { seats: true } },
            },
          },
        },
      });

      if (!cinema) {
        throw new AppError('NOT_FOUND', 404, 'Cinema not found');
      }

      const targetDate = date || todayDateStrVN();
      const { start, end } = vnDateRangeUtc(targetDate);
      const now = new Date();
      const closeMs = env.BOOKING_CLOSE_MINUTES * 60 * 1000;

      const showtimes = await prisma.showtime.findMany({
        where: {
          hall: { cinemaId: cinema.id },
          status: 'SCHEDULED',
          startsAt: { gte: start, lt: end },
        },
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          startsAt: true,
          audio: true,
          basePrice: true,
          status: true,
          hall: { select: { id: true, name: true, format: true } },
          movie: {
            select: { id: true, slug: true, title: true, ageRating: true, durationMin: true, posterUrl: true },
          },
        },
      });

      const moviesMap = new Map();
      for (const st of showtimes) {
        if (!moviesMap.has(st.movie.id)) {
          moviesMap.set(st.movie.id, { movie: st.movie, showtimes: [] });
        }
        moviesMap.get(st.movie.id).showtimes.push({
          showtimeId: st.id,
          startsAt: st.startsAt,
          audio: st.audio,
          basePrice: st.basePrice,
          hall: st.hall,
          bookable: st.status === 'SCHEDULED' && st.startsAt.getTime() - now.getTime() >= closeMs,
        });
      }

      return {
        cinema: {
          id: cinema.id,
          name: cinema.name,
          slug: cinema.slug,
          address: cinema.address,
          district: cinema.district,
          phone: cinema.phone,
          description: cinema.description,
          amenities: cinema.amenities,
          openingHours: cinema.openingHours,
          imageUrl: cinema.imageUrl,
          latitude: cinema.latitude,
          longitude: cinema.longitude,
          city: cinema.city,
          halls: cinema.halls.map((h) => ({
            id: h.id,
            name: h.name,
            format: h.format,
            seatCount: h._count.seats,
          })),
        },
        date: targetDate,
        movies: Array.from(moviesMap.values()),
      };
    },

    async listMovies({ status, genre, q, sort = 'newest', city, cursor, limit = 12 } = {}) {
      const cacheKey = `cache:movies:list:${JSON.stringify({ status, genre, q, sort, city, cursor, limit })}`;
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch {
        // Fail open on cache read
      }

      const now = new Date();
      const todayStr = todayDateStrVN(now);
      const todayUtc = new Date(`${todayStr}T00:00:00.000Z`);
      const fourteenDaysLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

      const where = {};

      if (status === 'now_showing') {
        where.releaseDate = { lte: todayUtc };
        where.showtimes = {
          some: {
            status: 'SCHEDULED',
            startsAt: { gte: now, lte: fourteenDaysLater },
            ...(city ? { hall: { cinema: { city: { slug: city } } } } : {}),
          },
        };
      } else if (status === 'coming_soon') {
        where.releaseDate = { gt: todayUtc };
      } else if (city) {
        where.showtimes = {
          some: {
            status: 'SCHEDULED',
            hall: { cinema: { city: { slug: city } } },
          },
        };
      }

      if (genre) {
        where.genres = { has: genre };
      }

      if (q && q.trim().length > 0) {
        const term = q.trim();
        const matches = await prisma.$queryRaw`
          SELECT id FROM "Movie"
          WHERE immutable_unaccent(lower("title")) LIKE '%' || immutable_unaccent(lower(${term})) || '%'
        `;
        const ids = matches.map((m) => m.id);
        if (ids.length === 0) {
          return { items: [], nextCursor: null };
        }
        where.id = { in: ids };
      }

      if (cursor) {
        where.id = where.id
          ? { in: where.id.in, gt: cursor }
          : { gt: cursor };
      }

      let orderBy = [{ releaseDate: 'desc' }, { id: 'asc' }];
      if (sort === 'rating') {
        orderBy = [{ ratingSum: 'desc' }, { id: 'asc' }];
      } else if (sort === 'popular') {
        orderBy = [{ ratingCount: 'desc' }, { releaseDate: 'desc' }, { id: 'asc' }];
      }

      const rows = await prisma.movie.findMany({
        where,
        orderBy,
        take: limit + 1,
        select: {
          id: true,
          slug: true,
          title: true,
          originalTitle: true,
          durationMin: true,
          genres: true,
          ageRating: true,
          releaseDate: true,
          posterUrl: true,
          backdropUrl: true,
          ratingSum: true,
          ratingCount: true,
        },
      });

      const hasMore = rows.length > limit;
      const items = (hasMore ? rows.slice(0, limit) : rows).map((m) => ({
        ...m,
        ratingAvg: m.ratingCount > 0 ? Number((m.ratingSum / m.ratingCount).toFixed(1)) : 0,
      }));
      const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;

      const result = { items, nextCursor };
      try {
        await redis.set(cacheKey, JSON.stringify(result), 'EX', 60);
      } catch {
        // Fail open on cache write
      }
      return result;
    },

    async getFeaturedMovies() {
      const now = new Date();
      const todayStr = todayDateStrVN(now);
      const todayUtc = new Date(`${todayStr}T00:00:00.000Z`);
      const fourteenDaysLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

      const movies = await prisma.movie.findMany({
        where: {
          isFeatured: true,
          OR: [
            { releaseDate: { gt: todayUtc } },
            {
              releaseDate: { lte: todayUtc },
              showtimes: {
                some: {
                  status: 'SCHEDULED',
                  startsAt: { gte: now, lte: fourteenDaysLater },
                },
              },
            },
          ],
        },
        orderBy: [{ featuredOrder: 'asc' }, { releaseDate: 'desc' }],
        take: 5,
        select: {
          id: true,
          slug: true,
          title: true,
          originalTitle: true,
          synopsis: true,
          durationMin: true,
          genres: true,
          ageRating: true,
          releaseDate: true,
          posterUrl: true,
          backdropUrl: true,
          trailerUrl: true,
          ratingSum: true,
          ratingCount: true,
        },
      });

      return movies.map((m) => ({
        ...m,
        ratingAvg: m.ratingCount > 0 ? Number((m.ratingSum / m.ratingCount).toFixed(1)) : 0,
      }));
    },

    async getMovieBySlug(slug) {
      const movie = await prisma.movie.findUnique({
        where: { slug },
      });
      if (!movie) {
        throw new AppError('NOT_FOUND', 404, 'Movie not found');
      }
      return {
        ...movie,
        ratingAvg: movie.ratingCount > 0 ? Number((movie.ratingSum / movie.ratingCount).toFixed(1)) : 0,
      };
    },

    async getMovieShowtimes(slug, { date, city } = {}) {
      const movie = await prisma.movie.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!movie) {
        throw new AppError('NOT_FOUND', 404, 'Movie not found');
      }

      const targetDate = date || todayDateStrVN();
      const { start, end } = vnDateRangeUtc(targetDate);
      const now = new Date();
      const closeMs = env.BOOKING_CLOSE_MINUTES * 60 * 1000;

      const showtimes = await prisma.showtime.findMany({
        where: {
          movieId: movie.id,
          status: 'SCHEDULED',
          startsAt: { gte: start, lt: end },
          ...(city ? { hall: { cinema: { city: { slug: city } } } } : {}),
        },
        orderBy: { startsAt: 'asc' },
        select: {
          id: true,
          startsAt: true,
          audio: true,
          basePrice: true,
          status: true,
          hall: {
            select: {
              id: true,
              format: true,
              _count: { select: { seats: true } },
              cinema: {
                select: { id: true, name: true, slug: true, address: true },
              },
            },
          },
          _count: {
            select: {
              bookingSeats: { where: { isActive: true } },
            },
          },
        },
      });

      const cinemaMap = new Map();
      for (const st of showtimes) {
        const cinema = st.hall.cinema;
        if (!cinemaMap.has(cinema.id)) {
          cinemaMap.set(cinema.id, { cinema, groupsMap: new Map() });
        }
        const entry = cinemaMap.get(cinema.id);
        const groupKey = `${st.hall.format}::${st.audio}`;
        if (!entry.groupsMap.has(groupKey)) {
          entry.groupsMap.set(groupKey, {
            format: st.hall.format,
            audio: st.audio,
            times: [],
          });
        }
        const totalSeats = st.hall._count.seats;
        const availableSeats = Math.max(0, totalSeats - st._count.bookingSeats);
        entry.groupsMap.get(groupKey).times.push({
          showtimeId: st.id,
          startsAt: st.startsAt,
          basePrice: st.basePrice,
          availableSeats,
          totalSeats,
          bookable: st.status === 'SCHEDULED' && st.startsAt.getTime() - now.getTime() >= closeMs,
        });
      }

      return Array.from(cinemaMap.values()).map((entry) => ({
        cinema: entry.cinema,
        groups: Array.from(entry.groupsMap.values()),
      }));
    },

    async getShowtimeById(showtimeId) {
      const showtime = await prisma.showtime.findUnique({
        where: { id: showtimeId },
        select: {
          id: true,
          startsAt: true,
          endsAt: true,
          audio: true,
          basePrice: true,
          status: true,
          movie: {
            select: { id: true, slug: true, title: true, ageRating: true, durationMin: true, posterUrl: true },
          },
          hall: {
            select: {
              id: true,
              name: true,
              format: true,
              rowCount: true,
              colCount: true,
              cinema: { select: { id: true, name: true, slug: true, address: true } },
            },
          },
        },
      });
      if (!showtime) {
        throw new AppError('NOT_FOUND', 404, 'Showtime not found');
      }
      return {
        ...showtime,
        pricing: {
          STANDARD: seatPrice(showtime.basePrice, 'STANDARD'),
          VIP: seatPrice(showtime.basePrice, 'VIP'),
          COUPLE: seatPrice(showtime.basePrice, 'COUPLE'),
        },
      };
    },

    async getShowtimeSeats(showtimeId) {
      const showtime = await prisma.showtime.findUnique({
        where: { id: showtimeId },
        select: { id: true, hallId: true, basePrice: true },
      });
      if (!showtime) {
        throw new AppError('NOT_FOUND', 404, 'Showtime not found');
      }

      const seats = await prisma.seat.findMany({
        where: { hallId: showtime.hallId },
        orderBy: [{ row: 'asc' }, { number: 'asc' }],
        select: {
          id: true,
          label: true,
          row: true,
          number: true,
          type: true,
          bookingSeats: {
            where: {
              showtimeId,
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

      const holdKeys = seats.map((s) => `hold:${showtimeId}:${s.id}`);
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
          type: seat.type,
          price: seatPrice(showtime.basePrice, seat.type),
          status,
        };
      });
    },
  };
}
