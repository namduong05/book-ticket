import { useQuery } from '@tanstack/react-query';
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Chip, EmptyState, ErrorState, Skeleton } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';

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
      label: i === 0 ? 'Hôm nay' : labelFmt.format(d),
    });
  }
  return days;
}

function formatTimeVN(iso) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function CinemaDetailPage() {
  const { slug } = useParams();
  const days = useMemo(() => buildNext7DaysVN(), []);
  const [selectedDate, setSelectedDate] = useState(days[0].value);

  const query = useQuery({
    queryKey: ['cinema', slug, selectedDate],
    queryFn: () => apiFetch(`/api/cinemas/${slug}?date=${selectedDate}`),
  });

  if (query.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 w-full" />
        <Skeleton variant="row" />
      </div>
    );
  }

  if (query.error || !query.data?.cinema) {
    return (
      <ErrorState
        message={query.error?.message || 'Không tìm thấy thông tin rạp.'}
        onRetry={query.refetch}
      />
    );
  }

  const { cinema, movies = [] } = query.data;
  const mapsUrl =
    cinema.latitude !== null &&
    cinema.latitude !== undefined &&
    cinema.longitude !== null &&
    cinema.longitude !== undefined
      ? `https://www.google.com/maps?q=${cinema.latitude},${cinema.longitude}`
      : null;

  return (
    <div className="space-y-8">
      <section className="overflow-hidden rounded-[20px] border border-[#262C3F] bg-[#131722]">
        <div className="aspect-[16/9] max-h-[320px] w-full bg-[#1B2030]">
          <img src={cinema.imageUrl} alt={cinema.name} className="h-full w-full object-cover" />
        </div>
        <div className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#F3F4F8]">{cinema.name}</h1>
              <p className="mt-1 text-sm text-[#9AA3B8]">{cinema.description}</p>
            </div>
            {mapsUrl && (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3.5 py-2 text-xs font-semibold text-[#F5B301] hover:border-[#F5B301]"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Mở Google Maps
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="grid gap-3 text-sm text-[#9AA3B8] sm:grid-cols-3">
            <p className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#F5B301]" aria-hidden="true" />
              <span>{cinema.address}</span>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4 shrink-0 text-[#F5B301]" aria-hidden="true" />
              <span>Giờ mở cửa: {cinema.openingHours}</span>
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-[#F5B301]" aria-hidden="true" />
              <span>{cinema.phone}</span>
            </p>
          </div>

          {cinema.amenities?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {cinema.amenities.map((a) => (
                <Badge key={a}>{a}</Badge>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold text-[#F3F4F8]">Phòng chiếu</h2>
        <div className="overflow-x-auto rounded-[16px] border border-[#262C3F] bg-[#131722]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#262C3F] text-xs uppercase text-[#9AA3B8]">
              <tr>
                <th className="px-4 py-3">Phòng</th>
                <th className="px-4 py-3">Định dạng</th>
                <th className="px-4 py-3">Số ghế</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262C3F]">
              {(cinema.halls || []).map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-3 font-medium text-[#F3F4F8]">{h.name}</td>
                  <td className="px-4 py-3">
                    <Badge tone={h.format} />
                  </td>
                  <td className="px-4 py-3 text-[#9AA3B8]">{h.seatCount} ghế</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F3F4F8]">Lịch chiếu theo phim</h2>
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

        {movies.length === 0 ? (
          <EmptyState title="Chưa có suất chiếu trong ngày này" description="Vui lòng chọn ngày khác." />
        ) : (
          <div className="space-y-4">
            {movies.map(({ movie, showtimes }) => (
              <div
                key={movie.id}
                className="flex flex-col gap-4 rounded-[16px] border border-[#262C3F] bg-[#131722] p-4 sm:flex-row"
              >
                <Link to={`/movies/${movie.slug}`} className="shrink-0">
                  <img
                    src={movie.posterUrl}
                    alt={movie.title}
                    loading="lazy"
                    className="aspect-[2/3] w-24 rounded-[12px] object-cover"
                  />
                </Link>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/movies/${movie.slug}`}
                      className="text-base font-bold text-[#F3F4F8] hover:text-[#F5B301]"
                    >
                      {movie.title}
                    </Link>
                    <Badge tone={movie.ageRating} />
                  </div>
                  <p className="text-xs text-[#9AA3B8]">{movie.durationMin} phút</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {showtimes.map((st) =>
                      st.bookable ? (
                        <Link
                          key={st.showtimeId}
                          to={`/showtimes/${st.showtimeId}`}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[#262C3F] bg-[#1B2030] px-3 py-1.5 text-xs font-semibold text-[#F3F4F8] hover:border-[#F5B301]"
                        >
                          <span>{formatTimeVN(st.startsAt)}</span>
                          <span className="text-[#9AA3B8]">· {st.hall.name}</span>
                        </Link>
                      ) : (
                        <button
                          key={st.showtimeId}
                          type="button"
                          disabled
                          className="min-h-[40px] cursor-not-allowed rounded-[10px] border border-[#262C3F] bg-[#131722] px-3 py-1.5 text-xs text-[#9AA3B8] opacity-50"
                        >
                          {formatTimeVN(st.startsAt)}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
