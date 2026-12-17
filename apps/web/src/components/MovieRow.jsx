import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { MovieCard } from './MovieCard.jsx';
import { EmptyState, ErrorState, Skeleton } from './ui/index.js';

export function MovieRow({
  title,
  viewAllTo,
  movies = [],
  isLoading = false,
  error = null,
  onRetry,
}) {
  const scrollerRef = useRef(null);

  function scrollBy(delta) {
    scrollerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-[#F3F4F8]">{title}</h2>
        <div className="flex items-center gap-2">
          {viewAllTo && (
            <Link to={viewAllTo} className="text-sm font-medium text-[#F5B301] hover:underline">
              Xem tất cả →
            </Link>
          )}
          <button
            type="button"
            aria-label={`Cuộn trái ${title}`}
            onClick={() => scrollBy(-320)}
            className="hidden rounded-full border border-[#262C3F] bg-[#131722] p-1.5 text-[#9AA3B8] hover:text-[#F3F4F8] sm:inline-flex"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Cuộn phải ${title}`}
            onClick={() => scrollBy(320)}
            className="hidden rounded-full border border-[#262C3F] bg-[#131722] p-1.5 text-[#9AA3B8] hover:text-[#F3F4F8] sm:inline-flex"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="w-[160px] shrink-0 sm:w-[190px]">
              <Skeleton variant="poster" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error.message || 'Không thể tải danh sách phim.'} onRetry={onRetry} />
      ) : movies.length === 0 ? (
        <EmptyState title="Chưa có phim phù hợp" />
      ) : (
        <div
          ref={scrollerRef}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
        >
          {movies.map((m) => (
            <div key={m.id} className="snap-start">
              <MovieCard movie={m} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
