import { useQuery } from '@tanstack/react-query';
import { CinemaCard } from '../components/CinemaCard.jsx';
import { Chip, EmptyState, ErrorState, Skeleton } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';
import { useCity } from '../lib/city.jsx';

const CITY_FILTERS = [
  { slug: '', name: 'Tất cả' },
  { slug: 'ho-chi-minh', name: 'TP.HCM' },
  { slug: 'ha-noi', name: 'Hà Nội' },
];

export function CinemasPage() {
  const { city, setCity } = useCity();

  const query = useQuery({
    queryKey: ['cinemas', city],
    queryFn: () => {
      const qs = city ? `?city=${encodeURIComponent(city)}` : '';
      return apiFetch(`/api/cinemas${qs}`);
    },
  });

  const cinemas = query.data?.cinemas || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-2xl font-bold text-[#F3F4F8]">Hệ thống rạp TicketRush</h1>
        <div className="flex flex-wrap gap-2">
          {CITY_FILTERS.map((c) => (
            <Chip key={c.slug || 'all'} active={city === c.slug} onClick={() => setCity(c.slug)}>
              {c.name}
            </Chip>
          ))}
        </div>
      </div>

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} variant="card" />
          ))}
        </div>
      ) : query.error ? (
        <ErrorState
          message={query.error.message || 'Không thể tải danh sách rạp.'}
          onRetry={query.refetch}
        />
      ) : cinemas.length === 0 ? (
        <EmptyState title="Chưa có rạp tại thành phố này" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cinemas.map((c) => (
            <CinemaCard key={c.id} cinema={c} />
          ))}
        </div>
      )}
    </div>
  );
}
