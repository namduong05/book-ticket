import { MovieCard } from './MovieCard.jsx';
import { EmptyState, ErrorState, Skeleton } from './ui/index.js';

export function RankedList({
  title = 'Top xem nhiều tuần này',
  movies = [],
  isLoading = false,
  error = null,
  onRetry,
}) {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold text-[#F3F4F8]">{title}</h2>
      {isLoading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="w-[190px] shrink-0">
              <Skeleton variant="poster" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error.message || 'Không thể tải bảng xếp hạng.'} onRetry={onRetry} />
      ) : movies.length === 0 ? (
        <EmptyState title="Chưa có dữ liệu xếp hạng" />
      ) : (
        <ol className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-2">
          {movies.map((movie, idx) => (
            <li key={movie.id} className="flex shrink-0 snap-start items-end gap-2">
              <span
                aria-label={`Hạng ${idx + 1}`}
                className="text-6xl leading-none font-extrabold text-[#F5B301]/35 select-none"
              >
                {idx + 1}
              </span>
              <MovieCard movie={movie} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
