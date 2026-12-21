import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CinemaCard } from '../components/CinemaCard.jsx';
import { HeroCarousel } from '../components/HeroCarousel.jsx';
import { MovieRow } from '../components/MovieRow.jsx';
import { RankedList } from '../components/RankedList.jsx';
import { ReviewCard } from '../components/ReviewCard.jsx';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';
import { useCity } from '../lib/city.jsx';

export function HomePage() {
  const { city } = useCity();

  const featuredQuery = useQuery({
    queryKey: ['movies', 'featured'],
    queryFn: () => apiFetch('/api/movies/featured'),
  });

  const nowShowingQuery = useQuery({
    queryKey: ['movies', 'now_showing', city],
    queryFn: () => apiFetch(`/api/movies?status=now_showing&city=${encodeURIComponent(city)}&limit=10`),
  });

  const trendingQuery = useQuery({
    queryKey: ['movies', 'trending'],
    queryFn: () => apiFetch('/api/movies/trending?limit=10'),
  });

  const comingSoonQuery = useQuery({
    queryKey: ['movies', 'coming_soon'],
    queryFn: () => apiFetch('/api/movies?status=coming_soon&limit=10'),
  });

  const cinemasQuery = useQuery({
    queryKey: ['cinemas', city],
    queryFn: () => apiFetch(`/api/cinemas?city=${encodeURIComponent(city)}`),
  });

  const reviewsQuery = useQuery({
    queryKey: ['reviews', 'featured'],
    queryFn: () => apiFetch('/api/reviews/featured'),
  });

  return (
    <div className="home-sections space-y-10">
      <HeroCarousel
        movies={featuredQuery.data?.movies || []}
        isLoading={featuredQuery.isLoading}
        error={featuredQuery.error}
        onRetry={featuredQuery.refetch}
      />

      <MovieRow
        title="Đang chiếu"
        viewAllTo="/movies?status=now_showing"
        movies={nowShowingQuery.data?.items || []}
        isLoading={nowShowingQuery.isLoading}
        error={nowShowingQuery.error}
        onRetry={nowShowingQuery.refetch}
      />

      <RankedList
        title="Top xem nhiều tuần này"
        movies={trendingQuery.data?.movies || []}
        isLoading={trendingQuery.isLoading}
        error={trendingQuery.error}
        onRetry={trendingQuery.refetch}
      />

      <MovieRow
        title="Sắp chiếu"
        viewAllTo="/movies?status=coming_soon"
        movies={comingSoonQuery.data?.items || []}
        isLoading={comingSoonQuery.isLoading}
        error={comingSoonQuery.error}
        onRetry={comingSoonQuery.refetch}
      />

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-ink">Rạp của chúng tôi</h2>
          <Link to="/cinemas" className="text-sm font-medium text-gold-ink hover:underline">
            Xem tất cả →
          </Link>
        </div>
        {cinemasQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} variant="card" />
            ))}
          </div>
        ) : cinemasQuery.error ? (
          <ErrorState
            message={cinemasQuery.error.message || 'Không thể tải danh sách rạp.'}
            onRetry={cinemasQuery.refetch}
          />
        ) : (cinemasQuery.data?.cinemas || []).length === 0 ? (
          <EmptyState title="Chưa có rạp tại thành phố này" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(cinemasQuery.data?.cinemas || []).slice(0, 4).map((c) => (
              <CinemaCard key={c.id} cinema={c} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-ink">Khách nói gì</h2>
        {reviewsQuery.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} variant="card" />
            ))}
          </div>
        ) : reviewsQuery.error ? (
          <ErrorState
            message={reviewsQuery.error.message || 'Không thể tải đánh giá.'}
            onRetry={reviewsQuery.refetch}
          />
        ) : (reviewsQuery.data?.reviews || []).length === 0 ? (
          <EmptyState title="Chưa có đánh giá nổi bật" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(reviewsQuery.data?.reviews || []).map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
