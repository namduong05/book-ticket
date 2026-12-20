import { useState } from 'react';
import { Button } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';

export function AdminPage() {
  const [movieId, setMovieId] = useState('');
  const [hallId, setHallId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [basePrice, setBasePrice] = useState('90000');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [tmdbId, setTmdbId] = useState('');
  const [ageRating, setAgeRating] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  async function handleImportMovie(event) {
    event.preventDefault();
    setImporting(true);
    setImportResult(null);
    try {
      const { movie } = await apiFetch('/api/admin/movies/import-tmdb', {
        method: 'POST',
        body: JSON.stringify({ tmdbId: Number(tmdbId), ageRating }),
      });
      setMovieId(movie.id);
      setImportResult({ message: `Đã lưu phim “${movie.title}”.` });
    } catch (err) {
      setImportResult({ error: err.message || 'Không thể nhập phim từ TMDB' });
    } finally {
      setImporting(false);
    }
  }

  async function handleCreateShowtime(e) {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await apiFetch('/api/admin/showtimes', {
        method: 'POST',
        body: JSON.stringify({
          movieId,
          hallId,
          startsAt: new Date(startsAt).toISOString(),
          basePrice: Number(basePrice),
        }),
      });
      setMessage('Đã tạo suất chiếu mới.');
    } catch (err) {
      setError(err.message || 'Không thể tạo suất chiếu');
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-bold text-[#F3F4F8]">Quản trị rạp phim</h1>

      <form onSubmit={handleImportMovie} className="space-y-4 rounded-[16px] border border-[#262C3F] bg-[#131722] p-5">
        <h2 className="text-lg font-semibold text-[#F3F4F8]">Nhập phim từ TMDB</h2>
        <label className="block text-sm text-[#F3F4F8]">
          Mã phim TMDB
          <input
            type="number"
            min="1"
            max="2147483647"
            required
            value={tmdbId}
            onChange={(event) => setTmdbId(event.target.value)}
            className="mt-1 block w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2"
          />
        </label>
        <label className="block text-sm text-[#F3F4F8]">
          Phân loại độ tuổi
          <select
            required
            value={ageRating}
            onChange={(event) => setAgeRating(event.target.value)}
            className="mt-1 block w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2"
          >
            <option value="">Chọn phân loại</option>
            {['P', 'K', 'T13', 'T16', 'T18'].map((rating) => (
              <option key={rating} value={rating}>{rating}</option>
            ))}
          </select>
        </label>
        {importResult?.error && <p role="alert" className="text-sm text-[#E5484D]">{importResult.error}</p>}
        {importResult?.message && <p role="status" className="text-sm text-[#30A46C]">{importResult.message}</p>}
        <Button type="submit" loading={importing}>Nhập phim</Button>
      </form>

      <form
        onSubmit={handleCreateShowtime}
        className="space-y-4 rounded-[16px] border border-[#262C3F] bg-[#131722] p-5"
      >
        <h2 className="text-lg font-semibold text-[#F3F4F8]">Tạo suất chiếu</h2>
        {message && (
          <div className="rounded-[12px] border border-[#30A46C]/40 bg-[#30A46C]/10 p-3 text-sm text-[#30A46C]">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-[12px] border border-[#E5484D]/40 bg-[#E5484D]/10 p-3 text-sm text-[#E5484D]" role="alert">
            {error}
          </div>
        )}
        <div>
          <label htmlFor="admin-movie" className="mb-1 block text-xs text-[#9AA3B8]">
            Movie ID (UUID)
          </label>
          <input
            id="admin-movie"
            required
            value={movieId}
            onChange={(e) => setMovieId(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8]"
          />
        </div>
        <div>
          <label htmlFor="admin-hall" className="mb-1 block text-xs text-[#9AA3B8]">
            Hall ID (UUID)
          </label>
          <input
            id="admin-hall"
            required
            value={hallId}
            onChange={(e) => setHallId(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8]"
          />
        </div>
        <div>
          <label htmlFor="admin-start" className="mb-1 block text-xs text-[#9AA3B8]">
            Giờ bắt đầu
          </label>
          <input
            id="admin-start"
            type="datetime-local"
            required
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8]"
          />
        </div>
        <div>
          <label htmlFor="admin-price" className="mb-1 block text-xs text-[#9AA3B8]">
            Giá cơ bản (VND)
          </label>
          <input
            id="admin-price"
            type="number"
            required
            value={basePrice}
            onChange={(e) => setBasePrice(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 text-sm text-[#F3F4F8]"
          />
        </div>
        <Button type="submit">Tạo suất chiếu</Button>
      </form>
    </div>
  );
}
