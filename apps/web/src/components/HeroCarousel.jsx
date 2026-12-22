import { ChevronLeft, ChevronRight, Play, Ticket } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { tmdbImageSrcSet } from '../lib/tmdbImages.js';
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
      className="relative overflow-hidden rounded-[20px] border border-outline bg-panel focus:outline-none focus-visible:outline-2 focus-visible:outline-[#F5B301]"
    >
      <div className="relative aspect-[16/9] max-h-[440px] w-full">
        <img
          src={current.backdropUrl}
          srcSet={tmdbImageSrcSet(current.backdropUrl, [300, 780, 1280])}
          sizes="(max-width: 1232px) calc(100vw - 32px), 1200px"
          fetchPriority="high"
          alt={current.title}
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
          <div className="mb-2 flex items-center gap-2">
            <Badge tone={current.ageRating} />
            <span className="text-xs text-subtle">{current.durationMin} phút</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-4xl">
            {current.title}
          </h1>
          <p className="mt-2 line-clamp-2 max-w-xl text-sm text-subtle">{current.synopsis}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to={`/movies/${current.slug}`}>
              <Button>
                <Ticket className="h-4 w-4" aria-hidden="true" />
                {current.hasBookableShowtime ? 'Đặt vé ngay' : 'Xem chi tiết'}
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
            className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full bg-canvas/70 p-2 text-ink hover:bg-canvas"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Slide tiếp theo"
            onClick={next}
            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full bg-canvas/70 p-2 text-ink hover:bg-canvas"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute right-6 bottom-0 flex">
            {movies.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                aria-label={`Chọn slide ${idx + 1}`}
                aria-current={idx === index % count ? 'true' : undefined}
                onClick={() => setIndex(idx)}
                className="grid h-6 w-6 place-items-center"
              >
                <span
                  className={`h-2 rounded-full transition-all ${
                    idx === index % count ? 'w-5 bg-[#F5B301]' : 'w-2 bg-subtle/50'
                  }`}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
