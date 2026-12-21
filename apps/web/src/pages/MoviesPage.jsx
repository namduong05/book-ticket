import { useInfiniteQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import { ClearSearchButton } from '../components/ClearSearchButton.jsx';
import { MovieCard } from '../components/MovieCard.jsx';
import { Button, Chip, EmptyState, ErrorState, Skeleton, Tabs } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';
import { useCity } from '../lib/city.jsx';

const GENRES = ['Hành động', 'Tâm lý', 'Hài', 'Kinh dị', 'Gia đình', 'Viễn tưởng', 'Trinh thám'];

const catalogPositions = new Map();

export function MoviesPage() {
  const { city } = useCity();
  const { key } = useLocation();
  const navigationType = useNavigationType();
  const [searchParams, setSearchParams] = useSearchParams();

  const status = searchParams.get('status') === 'coming_soon' ? 'coming_soon' : 'now_showing';
  const genre = searchParams.get('genre') || '';
  const sort = ['popular', 'rating', 'newest'].includes(searchParams.get('sort'))
    ? searchParams.get('sort')
    : 'newest';
  const q = searchParams.get('q') || '';

  const [qInput, setQInput] = useState(q);
  const [windowIndex, setWindowIndex] = useState(0);

  useEffect(() => {
    setQInput(q);
  }, [q]);

  useEffect(() => {
    const term = qInput.trim();
    if (term === q) return undefined;

    const timer = setTimeout(() => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (term) next.set('q', term);
          else next.delete('q');
          return next;
        },
        { replace: true }
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [qInput, q, setSearchParams]);

  function clearSearch() {
    setQInput('');
    if (q) updateParam('q', '');
  }

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  }

  function clearFilters() {
    const next = new URLSearchParams();
    next.set('status', status);
    setSearchParams(next);
    setQInput('');
  }

  useEffect(() => {
    setWindowIndex(navigationType === 'POP' ? catalogPositions.get(key)?.windowIndex ?? 0 : 0);
  }, [key, navigationType, status, genre, sort, q, city]);

  const query = useInfiniteQuery({
    queryKey: ['movies', 'list', { status, genre, sort, q, city }],
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ status, sort, limit: '12' });
      if (status === 'now_showing' && city) params.set('city', city);
      if (genre) params.set('genre', genre);
      if (q) params.set('q', q);
      if (pageParam) params.set('cursor', pageParam);
      return apiFetch(`/api/movies?${params.toString()}`, { signal });
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = [];
  const seen = new Set();
  for (const page of query.data?.pages || []) {
    for (const m of page.items || []) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        items.push(m);
      }
    }
  }

  useLayoutEffect(() => {
    const saved = navigationType === 'POP' && catalogPositions.get(key);
    if (!saved || !query.isSuccess || windowIndex !== saved.windowIndex) return;
    catalogPositions.delete(key);
    globalThis.scrollTo(0, saved.top);
  }, [key, navigationType, query.isSuccess, windowIndex]);

  return (
    <div
      className="space-y-6"
      onClickCapture={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (event.target.closest('a[href^="/movies/"]')) {
          catalogPositions.set(key, { top: globalThis.scrollY, windowIndex });
        }
      }}
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-2xl font-bold text-ink">Danh sách phim</h1>
        <Tabs
          value={status}
          onChange={(val) => updateParam('status', val)}
          tabs={[
            { value: 'now_showing', label: 'Đang chiếu' },
            { value: 'coming_soon', label: 'Sắp chiếu' },
          ]}
        />
      </div>

      <div className="flex flex-col gap-3 rounded-[16px] border border-outline bg-panel p-4 sm:flex-row sm:items-center sm:justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParam('q', qInput.trim());
          }}
          className="flex flex-1 items-center gap-2 rounded-[12px] border border-outline bg-raised px-3 py-2"
        >
          <Search className="h-4 w-4 text-subtle" aria-hidden="true" />
          <input
            type="search"
            value={qInput}
            onChange={(e) => setQInput(e.target.value)}
            placeholder="Tìm phim (có thể gõ không dấu)..."
            aria-label="Tìm kiếm phim"
            className="min-w-0 w-full bg-transparent [&::-webkit-search-cancel-button]:appearance-none text-sm text-ink placeholder-subtle focus:outline-none"
          />
          {(qInput || q) && (
            <ClearSearchButton
              searching={
                Boolean(qInput.trim()) &&
                (qInput.trim() !== q || (query.isFetching && !query.isFetchingNextPage))
              }
              onClear={clearSearch}
            />
          )}
        </form>

        <label className="flex items-center gap-2 text-sm text-subtle">
          <span>Sắp xếp:</span>
          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            className="rounded-[12px] border border-outline bg-raised px-3 py-2 text-sm text-ink focus:outline-none"
          >
            <option value="newest">Mới nhất</option>
            <option value="popular">Phổ biến</option>
            <option value="rating">Đánh giá cao</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <Chip active={!genre} onClick={() => updateParam('genre', '')}>
          Tất cả
        </Chip>
        {GENRES.map((g) => (
          <Chip
            key={g}
            active={genre === g}
            onClick={() => updateParam('genre', genre === g ? '' : g)}
          >
            {g}
          </Chip>
        ))}
      </div>

      {query.isLoading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 10 }, (_, idx) => (
            <Skeleton key={idx} variant="poster" />
          ))}
        </div>
      ) : query.error ? (
        <ErrorState
          message={query.error.message || 'Không thể tải danh sách phim.'}
          onRetry={query.refetch}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy phim phù hợp"
          description="Thử đổi từ khoá hoặc xoá bộ lọc để xem thêm phim."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Xoá bộ lọc
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {items.slice(windowIndex * 60, (windowIndex + 1) * 60).map((movie) => (
              <MovieCard key={movie.id} movie={movie} />
            ))}
          </div>
          {(query.hasNextPage || windowIndex > 0 || items.length > (windowIndex + 1) * 60) && (
            <div className="flex justify-center gap-2 pt-2">
              {windowIndex > 0 && (
                <Button variant="secondary" onClick={() => setWindowIndex(windowIndex - 1)}>
                  Trang trước
                </Button>
              )}
              {(query.hasNextPage || items.length > (windowIndex + 1) * 60) && (
                <Button
                  variant="secondary"
                  loading={query.isFetchingNextPage}
                  onClick={async () => {
                    const end = (windowIndex + 1) * 60;
                    const result = items.length > end ? query : await query.fetchNextPage();
                    const total = new Set(
                      result.data?.pages.flatMap((page) => page.items.map((movie) => movie.id))
                    ).size;
                    if (items.length >= end && total > end) setWindowIndex(windowIndex + 1);
                  }}
                >
                  Tải thêm
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
