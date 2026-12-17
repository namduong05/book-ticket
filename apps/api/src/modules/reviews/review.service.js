import { AppError } from '../../lib/errors.js';

function formatAuthorName(user) {
  if (user.displayName && user.displayName.trim().length > 0) {
    return user.displayName.trim();
  }
  const parts = (user.name || '').trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] || 'Khách';
  const last = parts[parts.length - 1];
  return `${parts[0]} ${last[0].toUpperCase()}.`;
}

function toPublicReview(r) {
  return {
    id: r.id,
    rating: r.rating,
    title: r.title,
    content: r.content,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    authorName: formatAuthorName(r.user),
    watchedAt: {
      cinemaName: r.booking?.showtime?.hall?.cinema?.name || '',
    },
    ...(r.movie ? { movie: r.movie } : {}),
  };
}

/**
 * Create ReviewService for gated movie reviews and atomic rating aggregation.
 * @param {object} deps
 * @param {import('@prisma/client').PrismaClient} deps.prisma
 */
export function createReviewService({ prisma }) {
  async function findMovieBySlugOrThrow(slug) {
    const movie = await prisma.movie.findUnique({
      where: { slug },
      select: { id: true, slug: true, title: true },
    });
    if (!movie) {
      throw new AppError('NOT_FOUND', 404, 'Movie not found');
    }
    return movie;
  }

  return {
    async checkEligibility({ userId, movieSlug }) {
      const movie = await findMovieBySlugOrThrow(movieSlug);
      const existing = await prisma.review.findUnique({
        where: { userId_movieId: { userId, movieId: movie.id } },
        select: { id: true },
      });
      if (existing) {
        return { eligible: false, alreadyReviewed: true, reason: 'ALREADY_REVIEWED' };
      }

      const now = new Date();
      const eligibleBooking = await prisma.booking.findFirst({
        where: {
          userId,
          status: 'CONFIRMED',
          showtime: {
            movieId: movie.id,
            endsAt: { lt: now },
          },
        },
        orderBy: { showtime: { endsAt: 'desc' } },
        select: { id: true },
      });

      if (!eligibleBooking) {
        return { eligible: false, alreadyReviewed: false, reason: 'NO_WATCHED_BOOKING' };
      }

      return { eligible: true, alreadyReviewed: false };
    },

    async createReview({ userId, movieSlug, rating, title, content }) {
      const movie = await findMovieBySlugOrThrow(movieSlug);
      const now = new Date();

      const eligibleBooking = await prisma.booking.findFirst({
        where: {
          userId,
          status: 'CONFIRMED',
          showtime: {
            movieId: movie.id,
            endsAt: { lt: now },
          },
        },
        orderBy: { showtime: { endsAt: 'desc' } },
        select: { id: true },
      });

      if (!eligibleBooking) {
        throw new AppError(
          'NOT_ELIGIBLE_TO_REVIEW',
          403,
          'Bạn cần có vé đã thanh toán và suất chiếu đã kết thúc để đánh giá'
        );
      }

      try {
        const review = await prisma.$transaction(async (tx) => {
          const created = await tx.review.create({
            data: {
              userId,
              movieId: movie.id,
              bookingId: eligibleBooking.id,
              rating,
              title: title || null,
              content,
            },
            include: {
              user: { select: { name: true, displayName: true } },
              booking: {
                select: {
                  showtime: {
                    select: { hall: { select: { cinema: { select: { name: true } } } } },
                  },
                },
              },
            },
          });

          await tx.movie.update({
            where: { id: movie.id },
            data: {
              ratingSum: { increment: rating },
              ratingCount: { increment: 1 },
            },
          });

          return created;
        });

        return toPublicReview(review);
      } catch (err) {
        if (err?.code === 'P2002') {
          throw new AppError('ALREADY_REVIEWED', 409, 'Bạn đã đánh giá phim này rồi');
        }
        throw err;
      }
    },

    async updateMyReview({ userId, movieSlug, rating, title, content }) {
      const movie = await findMovieBySlugOrThrow(movieSlug);

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.review.findUnique({
          where: { userId_movieId: { userId, movieId: movie.id } },
        });
        if (!existing) {
          throw new AppError('NOT_FOUND', 404, 'Review not found');
        }

        const nextRating = rating ?? existing.rating;
        const delta = nextRating - existing.rating;

        const saved = await tx.review.update({
          where: { id: existing.id },
          data: {
            ...(rating !== undefined ? { rating } : {}),
            ...(title !== undefined ? { title: title || null } : {}),
            ...(content !== undefined ? { content } : {}),
          },
          include: {
            user: { select: { name: true, displayName: true } },
            booking: {
              select: {
                showtime: {
                  select: { hall: { select: { cinema: { select: { name: true } } } } },
                },
              },
            },
          },
        });

        if (delta !== 0) {
          await tx.movie.update({
            where: { id: movie.id },
            data: { ratingSum: { increment: delta } },
          });
        }

        return saved;
      });

      return toPublicReview(updated);
    },

    async deleteMyReview({ userId, movieSlug }) {
      const movie = await findMovieBySlugOrThrow(movieSlug);

      await prisma.$transaction(async (tx) => {
        const existing = await tx.review.findUnique({
          where: { userId_movieId: { userId, movieId: movie.id } },
        });
        if (!existing) {
          throw new AppError('NOT_FOUND', 404, 'Review not found');
        }

        await tx.review.delete({ where: { id: existing.id } });
        await tx.movie.update({
          where: { id: movie.id },
          data: {
            ratingSum: { decrement: existing.rating },
            ratingCount: { decrement: 1 },
          },
        });
      });
    },

    async listMovieReviews({ movieSlug, sort = 'newest', cursor, limit = 10 }) {
      const movie = await findMovieBySlugOrThrow(movieSlug);

      const grouped = await prisma.review.groupBy({
        by: ['rating'],
        where: { movieId: movie.id, isHidden: false },
        _count: { _all: true },
      });

      const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
      let totalCount = 0;
      let totalSum = 0;
      for (const g of grouped) {
        distribution[g.rating] = g._count._all;
        totalCount += g._count._all;
        totalSum += g.rating * g._count._all;
      }

      const orderBy =
        sort === 'highest'
          ? [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }]
          : [{ createdAt: 'desc' }, { id: 'desc' }];

      const rows = await prisma.review.findMany({
        where: { movieId: movie.id, isHidden: false },
        orderBy,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          user: { select: { name: true, displayName: true } },
          booking: {
            select: {
              showtime: {
                select: { hall: { select: { cinema: { select: { name: true } } } } },
              },
            },
          },
        },
      });

      const hasMore = rows.length > limit;
      const items = (hasMore ? rows.slice(0, limit) : rows).map(toPublicReview);
      const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;

      return {
        items,
        nextCursor,
        summary: {
          avg: totalCount > 0 ? Number((totalSum / totalCount).toFixed(1)) : 0,
          count: totalCount,
          distribution,
        },
      };
    },

    async getFeaturedReviews() {
      const rows = await prisma.review.findMany({
        where: { isHidden: false, rating: { gte: 4 } },
        orderBy: { createdAt: 'desc' },
        take: 6,
        include: {
          user: { select: { name: true, displayName: true } },
          movie: { select: { id: true, slug: true, title: true, posterUrl: true } },
          booking: {
            select: {
              showtime: {
                select: { hall: { select: { cinema: { select: { name: true } } } } },
              },
            },
          },
        },
      });
      return rows.map(toPublicReview);
    },
  };
}
