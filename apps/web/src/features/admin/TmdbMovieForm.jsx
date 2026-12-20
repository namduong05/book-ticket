import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ClearSearchButton } from '../../components/ClearSearchButton.jsx';
import { Button } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';

const inputClass = 'mt-1 block w-full rounded-xl border border-[#262C3F] bg-[#1B2030] px-3 py-2';
const ageRatings = ['P', 'K', 'T13', 'T16', 'T18'];

export function TmdbMovieForm({ onSaved }) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const term = query.trim();

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(term), 500);
    return () => clearTimeout(timer);
  }, [term]);

  const search = useQuery({
    queryKey: ['admin-tmdb-search', debouncedQuery],
    queryFn: ({ signal }) =>
      apiFetch(`/api/admin/tmdb/movies?${new URLSearchParams({ q: debouncedQuery })}`, { signal }),
    enabled: !selected && term === debouncedQuery && term.length >= 2,
    retry: false,
  });
  const details = useQuery({
    queryKey: ['admin-tmdb-movie', selected?.tmdbId],
    queryFn: ({ signal }) => apiFetch(`/api/admin/tmdb/movies/${selected.tmdbId}`, { signal }),
    enabled: Boolean(selected),
    retry: false,
  });
  const save = useMutation({
    mutationFn: (movie) =>
      apiFetch('/api/admin/movies/import-tmdb', {
        method: 'POST',
        body: JSON.stringify(movie),
      }),
    onSuccess: async ({ movie }) => {
      await onSaved(movie);
      setSelected(null);
      setQuery('');
      setDebouncedQuery('');
    },
  });
  const results = search.data?.movies || [];
  const showResults = !selected && term.length >= 2 && term === debouncedQuery;
  const movie = details.data?.movie;

  return (
    <div className="space-y-4 rounded-2xl border border-[#262C3F] bg-[#131722] p-5">
      <h2 className="text-lg font-semibold">Nhập phim từ TMDB</h2>
      <div className="relative">
        <label className="block text-sm">
          Tìm phim trên TMDB
          <input
            type="search"
            value={query}
            maxLength={120}
            disabled={save.isPending}
            className={`${inputClass} pr-11 [&::-webkit-search-cancel-button]:appearance-none`}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(null);
              save.reset();
            }}
          />
        </label>
        {query && (
          <div className="absolute right-2 bottom-1.5">
            <ClearSearchButton
              searching={
                !selected && term.length >= 2 && (term !== debouncedQuery || search.isFetching)
              }
              disabled={save.isPending}
              onClear={() => {
                setQuery('');
                setDebouncedQuery('');
                setSelected(null);
                save.reset();
              }}
            />
          </div>
        )}
      </div>
      {showResults && (
        <div className="space-y-2">
          {search.isError && <p role="alert">{search.error.message}</p>}
          {search.isSuccess && results.length === 0 && <p>Không tìm thấy phim.</p>}
          {results.length > 0 && (
            <ul
              aria-label="Phim tìm thấy trên TMDB"
              className="max-h-80 divide-y divide-[#262C3F] overflow-auto"
            >
              {results.map((result) => (
                <li key={result.tmdbId}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-[#1B2030] focus-visible:outline-2 focus-visible:outline-[#F5B301]"
                    onClick={() => {
                      setSelected(result);
                      save.reset();
                    }}
                  >
                    {result.posterUrl && (
                      <img
                        src={result.posterUrl}
                        alt=""
                        className="h-14 w-9 rounded object-cover"
                      />
                    )}
                    <span>
                      <span className="block font-semibold">{result.title}</span>
                      <span className="text-sm text-[#9AA3B8]">
                        {[
                          result.originalTitle !== result.title && result.originalTitle,
                          result.releaseDate?.slice(0, 4),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {selected && details.isPending && <p role="status">Đang tải chi tiết phim…</p>}
      {selected && details.isError && (
        <div role="alert" className="space-y-2">
          <p>{details.error.message}</p>
          <Button variant="secondary" onClick={() => details.refetch()}>
            Thử lại
          </Button>
        </div>
      )}
      {selected && movie && <MovieDraft key={movie.tmdbId} movie={movie} save={save} />}
      {save.isSuccess && (
        <p role="status" className="text-[#30A46C]">
          Đã lưu phim “{save.data.movie.title}”.
        </p>
      )}
    </div>
  );
}

function MovieDraft({ movie, save }) {
  const suggestion = movie.ratingSuggestion;
  const [draft, setDraft] = useState({
    title: movie.title,
    posterUrl: movie.posterUrl || '',
    durationMin: movie.durationMin ?? '',
    synopsis: movie.synopsis,
    releaseDate: movie.releaseDate?.slice(0, 10) || '',
    ageRating: suggestion?.ageRating || '',
  });
  const setField = (event) => {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({ ...draft, tmdbId: movie.tmdbId, durationMin: Number(draft.durationMin) });
      }}
    >
      <fieldset disabled={save.isPending} className="grid gap-4 md:grid-cols-[130px_1fr]">
        {/^https?:\/\//i.test(draft.posterUrl) && (
          <img
            src={draft.posterUrl}
            alt="Xem trước poster"
            className="aspect-[2/3] w-32 rounded-xl object-cover"
          />
        )}
        <div className="space-y-4 md:col-start-2">
          <label className="block text-sm">
            Tên phim
            <input
              className={inputClass}
              name="title"
              value={draft.title}
              onChange={setField}
              required
              maxLength={300}
            />
          </label>
          <label className="block text-sm">
            URL poster
            <input
              className={inputClass}
              type="url"
              name="posterUrl"
              value={draft.posterUrl}
              onChange={setField}
              required
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              Thời lượng (phút)
              <input
                className={inputClass}
                type="number"
                name="durationMin"
                value={draft.durationMin}
                onChange={setField}
                required
                min="1"
                max="1440"
              />
            </label>
            <label className="block text-sm">
              Ngày phát hành
              <input
                className={inputClass}
                type="date"
                name="releaseDate"
                value={draft.releaseDate}
                onChange={setField}
                required
              />
            </label>
          </div>
          <label className="block text-sm">
            Mô tả
            <textarea
              className={inputClass}
              name="synopsis"
              rows="4"
              value={draft.synopsis}
              onChange={setField}
              required
              maxLength={12000}
            />
          </label>
          <label className="block text-sm">
            Phân loại độ tuổi
            <select
              className={inputClass}
              name="ageRating"
              value={draft.ageRating}
              onChange={setField}
              required
              aria-describedby="tmdb-rating-source"
            >
              <option value="">Chọn phân loại</option>
              {ageRatings.map((rating) => (
                <option key={rating} value={rating}>
                  {rating}
                </option>
              ))}
            </select>
          </label>
          <p id="tmdb-rating-source" className="text-sm text-[#9AA3B8]">
            {suggestion?.ageRating
              ? `Gợi ý ${suggestion.ageRating} từ nhãn ${suggestion.certification} (${suggestion.country === 'VN' ? 'VN' : 'quy đổi từ US'}).`
              : suggestion
                ? `TMDB ghi nhãn ${suggestion.certification} tại VN. Cần kiểm tra trước khi chọn.`
                : 'TMDB chưa có phân loại phù hợp.'}{' '}
            Đối chiếu với quyết định duyệt phim thực tế tại Việt Nam trước khi lưu.
          </p>
          {save.isError && (
            <p role="alert" className="text-[#E5484D]">
              {save.error.message}
            </p>
          )}
          <Button type="submit" loading={save.isPending}>
            Lưu
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
