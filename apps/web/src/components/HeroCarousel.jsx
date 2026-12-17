import { ChevronLeft, ChevronRight, Play, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, ErrorState, Skeleton } from './ui/index.js';

export function HeroCarousel({ movies = [], isLoading = false, error = null, onRetry }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = movies.length;

  const next = useCallback(() => {
    if (count > 0) setIndex((prev) => (prev + 1) % count);
  }, [count]);

  const prev = useCallback(() => {
    if (count > 0) setIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (count <= 1 || paused) return undefined;
    const timer = setInterval(next, 6000);
    return () => clearInterval(timer);
  }, [count, paused, next]);

  function handleKeyDown(e) {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    }
  }

  if (isLoading) {
    return <Skeleton className="aspect-[16/9] max-h-[440px] w-full" />;
  }

  if (error) {
    return <ErrorState message={error.message || 'Không thể tải phim nổi bật.'} onRetry={onRetry} />;
  }

  if (count === 0) {
    return null;
  }

  const current = movies[index % count];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Phim nổi bật"
      tabIndex={0}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={handleKeyDown}
      className="relative overflow-hidden rounded-[20px] border border-[#262C3F] bg-[#131722] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#F5B301]"
    >
      <div className="relative aspect-[16/9] max-h-[440px] w-full">
        <img
          src={current.backdropUrl}
          alt={current.title}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D12] via-[#0B0D12]/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
          <div className="mb-2 flex items-center gap-2">
            <Badge tone={current.ageRating} />
            <span className="text-xs text-[#9AA3B8]">{current.durationMin} phút</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#F3F4F8] sm:text-4xl">
            {current.title}
          </h1>
          <p className="mt-2 line-clamp-2 max-w-xl text-sm text-[#9AA3B8]">{current.synopsis}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to={`/movies/${current.slug}`}>
              <Button>
                <Ticket className="h-4 w-4" aria-hidden="true" />
                Đặt vé ngay
              </Button>
            </Link>
            {current.trailerUrl && (
              <Link to={`/movies/${current.slug}?trailer=1`}>
                <Button variant="secondary">
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Xem trailer
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Slide trước"
            onClick={prev}
            className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-[#0B0D12]/70 p-2 text-[#F3F4F8] hover:bg-[#0B0D12]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Slide tiếp theo"
            onClick={next}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-[#0B0D12]/70 p-2 text-[#F3F4F8] hover:bg-[#0B0D12]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute right-6 bottom-4 flex gap-1.5">
            {movies.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                aria-label={`Chọn slide ${idx + 1}`}
                aria-current={idx === index % count ? 'true' : undefined}
                onClick={() => setIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === index % count ? 'w-6 bg-[#F5B301]' : 'w-2 bg-[#9AA3B8]/50'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
