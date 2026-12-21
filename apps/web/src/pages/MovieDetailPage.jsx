import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Calendar, Clock, Play, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { ReviewCard } from '../components/ReviewCard.jsx';
import { ReviewModal } from '../components/ReviewModal.jsx';
import { ShowtimeButton } from '../components/ShowtimeButton.jsx';
import {
  Badge,
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Modal,
  RatingBars,
  Skeleton,
} from '../components/ui/index.js';
import { tmdbImageSrcSet } from '../lib/tmdbImages.js';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useCity } from '../lib/city.jsx';

function isSafeYoutubeEmbedUrl(url) {
  if (!url || typeof url !== 'string') return false;
  return /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\/[A-Za-z0-9_-]+/.test(
    url
  );
}

function buildNext7DaysVN() {
  const days = [];
  const now = Date.now();
  const valueFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const labelFmt = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(now + i * 24 * 60 * 60 * 1000);
    days.push({
      value: valueFmt.format(d),
      label: i === 0 ? `Hôm nay` : labelFmt.format(d),
    });
  }
  return days;
}

export function MovieDetailPage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { city } = useCity();

  const days = useMemo(() => buildNext7DaysVN(), []);
  const [selectedDate, setSelectedDate] = useState(days[0].value);
  const [reviewSort, setReviewSort] = useState('newest');
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const movieQuery = useQuery({
    queryKey: ['movie', slug],
    queryFn: () => apiFetch(`/api/movies/${slug}`),
  });

  const showtimesQuery = useQuery({
    queryKey: ['movie-showtimes', slug, selectedDate, city],
    queryFn: () =>
      apiFetch(
        `/api/movies/${slug}/showtimes?date=${selectedDate}&city=${encodeURIComponent(city)}`
      ),
  });

  const nextShowtimeQuery = useQuery({
    queryKey: ['next-movie-showtime', slug, city, selectedDate, days.at(-1).value],
    enabled: Boolean(movieQuery.data?.movie) &&
      showtimesQuery.isSuccess && showtimesQuery.data.showtimes.length === 0,
    queryFn: async ({ signal }) => {
      for (const day of days.filter(({ value }) => value > selectedDate)) {
        const params = new URLSearchParams({ date: day.value, city });
        const { showtimes } = await apiFetch(`/api/movies/${slug}/showtimes?${params}`, { signal });
        if (showtimes.length) return day;
      }
      return null;
    },
    retry: false,
  });

  const eligibilityQuery = useQuery({
    queryKey: ['review-eligibility', slug],
    queryFn: () => apiFetch(`/api/movies/${slug}/reviews/eligibility`),
    enabled: Boolean(user),
  });

  const reviewsQuery = useInfiniteQuery({
    queryKey: ['movie-reviews', slug, reviewSort],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ sort: reviewSort, limit: '5' });
      if (pageParam) qs.set('cursor', pageParam);
      return apiFetch(`/api/movies/${slug}/reviews?${qs.toString()}`);
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  if (movieQuery.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full" />
        <Skeleton variant="row" />
      </div>
    );
  }

  if (movieQuery.error || !movieQuery.data?.movie) {
    return (
      <ErrorState
        message={movieQuery.error?.message || 'Không tìm thấy thông tin phim.'}
        onRetry={movieQuery.refetch}
      />
    );
  }

  const movie = movieQuery.data.movie;
  const hasSafeTrailer = isSafeYoutubeEmbedUrl(movie.trailerUrl);
  const showtimes = showtimesQuery.data?.showtimes || [];
  const summary = reviewsQuery.data?.pages?.[0]?.summary || {
    avg: movie.ratingAvg || 0,
    count: movie.ratingCount || 0,
    distribution: {},
  };
  const reviews = reviewsQuery.data?.pages.flatMap((p) => p.items) || [];

  return (
    <div className="space-y-10">
      <section className="relative overflow-hidden rounded-[20px] border border-outline bg-panel">
        <div className="relative min-h-[260px] w-full">
          <img
            src={movie.backdropUrl}
            srcSet={tmdbImageSrcSet(movie.backdropUrl, [300, 780, 1280])}
            sizes="(max-width: 1232px) calc(100vw - 32px), 1200px"
            fetchPriority="high"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-transparent" />
          <div className="relative flex flex-col gap-6 p-6 sm:flex-row sm:p-8">
            <img
              src={movie.posterUrl}
              srcSet={tmdbImageSrcSet(movie.posterUrl, [154, 185, 342, 500])}
              sizes="(min-width: 640px) 176px, 144px"
              width={176}
              height={264}
              alt={movie.title}
              className="aspect-[2/3] w-36 shrink-0 rounded-[14px] border border-outline object-cover shadow-lg sm:w-44"
            />
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={movie.ageRating} />
                <span className="flex items-center gap-1 text-xs text-subtle">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {movie.durationMin} phút
                </span>
                {movie.ratingAvg > 0 && (
                  <span className="flex items-center gap-1 text-xs font-semibold text-gold-ink">
                    <Star className="h-3.5 w-3.5 fill-gold-ink" aria-hidden="true" />
                    {movie.ratingAvg} ({movie.ratingCount})
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">{movie.title}</h1>
              <p className="text-sm text-subtle">{movie.genres.join(' · ')}</p>
              <p className="max-w-2xl text-sm leading-relaxed text-ink/90">{movie.synopsis}</p>
              <p className="text-xs text-subtle">
                Đạo diễn: <span className="text-ink">{movie.director}</span> · Diễn viên:{' '}
                <span className="text-ink">{movie.cast.join(', ')}</span>
              </p>
              {hasSafeTrailer && (
                <div className="pt-2">
                  <Button variant="secondary" size="sm" onClick={() => setTrailerOpen(true)}>
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Xem trailer
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-gold-ink" aria-hidden="true" />
          <h2 className="text-xl font-bold text-ink">Lịch chiếu</h2>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {days.map((d) => (
            <Chip
              key={d.value}
              active={selectedDate === d.value}
              onClick={() => setSelectedDate(d.value)}
            >
              {d.label}
            </Chip>
          ))}
        </div>

        {showtimesQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton variant="row" />
            <Skeleton variant="row" />
          </div>
        ) : showtimesQuery.error ? (
          <ErrorState
            message={showtimesQuery.error.message || 'Không thể tải lịch chiếu.'}
            onRetry={showtimesQuery.refetch}
          />
        ) : showtimes.length === 0 ? (
          <EmptyState
            title="Chưa có suất chiếu trong ngày này"
            description={nextShowtimeQuery.data
              ? `Ngày kế tiếp có suất: ${nextShowtimeQuery.data.label}.`
              : 'Hãy thử chọn ngày khác hoặc đổi thành phố ở thanh trên cùng.'}
            action={nextShowtimeQuery.data && (
              <Button onClick={() => setSelectedDate(nextShowtimeQuery.data.value)}>
                Xem suất ngày {nextShowtimeQuery.data.label}
              </Button>
            )}
          />
        ) : (
          <div className="space-y-4">
            {showtimes.map(({ cinema, groups }) => (
              <div
                key={cinema.id}
                className="space-y-4 rounded-[16px] border border-outline bg-panel p-5"
              >
                <div>
                  <h3 className="text-base font-bold text-ink">{cinema.name}</h3>
                  <p className="text-xs text-subtle">{cinema.address}</p>
                </div>
                <div className="space-y-3">
                  {groups.map((grp) => (
                    <div key={`${grp.format}-${grp.audio}`} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={grp.format} />
                        <span className="text-xs font-medium text-subtle">{grp.audio}</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {grp.times.map((slot) => (
                          <ShowtimeButton key={slot.showtimeId} slot={slot} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-ink">Đánh giá từ khán giả</h2>
          {eligibilityQuery.data?.eligible && (
            <Button size="sm" onClick={() => setReviewOpen(true)}>
              Viết đánh giá
            </Button>
          )}
        </div>

        <div className="grid gap-6 rounded-[16px] border border-outline bg-panel p-5 sm:grid-cols-3">
          <div className="flex flex-col items-center justify-center border-b border-outline pb-4 sm:border-r sm:border-b-0 sm:pr-4 sm:pb-0">
            <span className="text-4xl font-extrabold text-gold-ink">{summary.avg}</span>
            <span className="mt-1 text-xs text-subtle">{summary.count} đánh giá</span>
          </div>
          <div className="sm:col-span-2">
            <RatingBars distribution={summary.distribution} total={summary.count} />
          </div>
        </div>

        <div className="flex gap-2">
          <Chip active={reviewSort === 'newest'} onClick={() => setReviewSort('newest')}>
            Mới nhất
          </Chip>
          <Chip active={reviewSort === 'highest'} onClick={() => setReviewSort('highest')}>
            Điểm cao nhất
          </Chip>
        </div>

        {reviewsQuery.isPending ? (
          <Skeleton variant="card" />
        ) : reviewsQuery.isError ? (
          <ErrorState message="Không thể tải đánh giá." onRetry={reviewsQuery.refetch} />
        ) : reviews.length === 0 ? (
          <EmptyState title="Chưa có đánh giá nào cho phim này" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {reviews.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        )}

        {reviewsQuery.hasNextPage && (
          <div className="flex justify-center">
            <Button
              variant="secondary"
              loading={reviewsQuery.isFetchingNextPage}
              onClick={() => reviewsQuery.fetchNextPage()}
            >
              Xem thêm đánh giá
            </Button>
          </div>
        )}
      </section>

      {hasSafeTrailer && (
        <Modal open={trailerOpen || params.get('trailer') === '1'} onClose={() => {
          setTrailerOpen(false);
          if (params.has('trailer')) {
            const next = new URLSearchParams(params);
            next.delete('trailer');
            setParams(next, { replace: true });
          }
        }} title={`Trailer: ${movie.title}`}>
          <div className="aspect-video w-full overflow-hidden rounded-[12px] bg-black">
            <iframe
              src={movie.trailerUrl}
              title={`Trailer ${movie.title}`}
              loading="lazy"
              allowFullScreen
              className="h-full w-full border-0"
            />
          </div>
        </Modal>
      )}

      <ReviewModal open={reviewOpen} onClose={() => setReviewOpen(false)} movieSlug={slug} />
    </div>
  );
}
