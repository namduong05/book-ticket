import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Film, LayoutDashboard } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import {
  AdminMovieEditor,
  AdminReviews,
  CancelShowtimeButton,
} from '../features/admin/AdminManagement.jsx';
import { AdminSalesCharts } from '../features/admin/AdminSalesCharts.jsx';
import { TmdbMovieForm } from '../features/admin/TmdbMovieForm.jsx';
import { Button } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const sections = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'movies', label: 'Phim', icon: Film },
  { id: 'showtimes', label: 'Suất chiếu', icon: CalendarDays },
  { id: 'reviews', label: 'Đánh giá', icon: Film },
];
const formatNumber = new Intl.NumberFormat('vi-VN');
const formatCurrency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const formatDate = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function AdminPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [section, setSection] = useState('overview');
  const dashboard = useQuery({
    queryKey: ['admin-dashboard', user.id],
    queryFn: ({ signal }) => apiFetch('/api/admin/dashboard', { signal }),
  });
  const { stats, movies = [], halls = [], showtimes = [] } = dashboard.data || {};
  const refreshDashboard = () => queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });

  async function handleLogout() {
    try {
      await logout();
    } finally {
      queryClient.removeQueries({ queryKey: ['admin-dashboard'] });
      queryClient.removeQueries({ queryKey: ['admin-sales-history'] });
      queryClient.removeQueries({ queryKey: ['admin-showtime-availability'] });
      navigate('/login', { replace: true });
    }
  }

  const [movieId, setMovieId] = useState('');
  const [hallId, setHallId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [basePrice, setBasePrice] = useState('90000');
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const startDate = new Date(`${startsAt}+07:00`);
  const startIso = startsAt && !Number.isNaN(startDate.getTime()) ? startDate.toISOString() : '';
  const availability = useQuery({
    queryKey: ['admin-showtime-availability', user.id, movieId, startIso],
    queryFn: ({ signal }) =>
      apiFetch(
        `/api/admin/showtimes/availability?${new URLSearchParams({
          movieId,
          startsAt: startIso,
        })}`,
        { signal }
      ),
    enabled: section === 'showtimes' && Boolean(movieId && startIso),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const availabilityReady = availability.isSuccess && !availability.isFetching;
  const availableHalls = availabilityReady
    ? halls.filter((hall) => !availability.data.unavailableHallIds.includes(hall.id))
    : [];
  const selectedHall = availableHalls.some((hall) => hall.id === hallId) ? hallId : '';

  async function handleCreateShowtime(e) {
    e.preventDefault();
    if (!selectedHall) return;
    setCreating(true);
    setMessage('');
    setError('');
    try {
      await apiFetch('/api/admin/showtimes', {
        method: 'POST',
        body: JSON.stringify({
          movieId,
          hallId: selectedHall,
          startsAt: startIso,
          basePrice: Number(basePrice),
        }),
      });
      setHallId('');
      await Promise.all([
        refreshDashboard(),
        queryClient.invalidateQueries({ queryKey: ['admin-showtime-availability'] }),
      ]);
      setMessage('Đã tạo suất chiếu mới.');
    } catch (err) {
      if (err.code === 'SHOWTIME_OVERLAP') {
        setHallId('');
        await queryClient.invalidateQueries({ queryKey: ['admin-showtime-availability'] });
      }
      setError(err.message || 'Không thể tạo suất chiếu');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[230px_1fr]">
      <aside className="border-b border-outline bg-panel p-5 lg:sticky lg:top-0 lg:h-dvh lg:self-start lg:overflow-y-auto lg:border-r lg:border-b-0">
        <Link to="/" className="text-xl font-bold">
          Book<span className="text-gold-ink">Tickets</span>
        </Link>
        <nav aria-label="Quản trị" className="mt-6 flex flex-wrap gap-2 lg:flex-col">
          {sections.map(({ id, label, icon: Icon }) => (
            <Button
              key={id}
              variant={section === id ? 'primary' : 'ghost'}
              aria-pressed={section === id}
              className="justify-start"
              onClick={() => setSection(id)}
            >
              <Icon size={17} aria-hidden="true" />
              {label}
            </Button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 space-y-6 p-5 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-subtle">Quản trị rạp phim</p>
            <h1 className="text-3xl font-bold">
              {sections.find(({ id }) => id === section).label}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button variant="secondary" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        </header>
        {dashboard.isPending && <p role="status">Đang tải dữ liệu quản trị…</p>}
        {dashboard.isError && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p>Không thể tải dữ liệu quản trị.</p>
            <Button variant="secondary" onClick={() => dashboard.refetch()}>
              Thử lại
            </Button>
          </div>
        )}
        {section === 'overview' && stats && (
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Doanh thu đã thanh toán', formatCurrency.format(stats.revenue)],
              ['Vé đã bán', formatNumber.format(stats.ticketsSold)],
              ['Suất chiếu sắp tới', formatNumber.format(stats.upcomingCount)],
              ['Phim trong danh mục', formatNumber.format(stats.movieCount)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-outline bg-panel p-5">
                <dt className="text-sm text-subtle">{label}</dt>
                <dd className="mt-3 text-2xl font-bold text-gold-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        {section === 'overview' && <AdminSalesCharts userId={user.id} />}

        {section === 'reviews' && <AdminReviews userId={user.id} />}
        <section hidden={section !== 'movies'} className="space-y-5">
          <TmdbMovieForm
            onSaved={async (movie) => {
              setMovieId(movie.id);
              await refreshDashboard();
            }}
          />

          {dashboard.data && (
            <div className="rounded-2xl border border-outline bg-panel p-5">
              <h2 className="mb-3 text-lg font-semibold">Danh mục phim</h2>
              {movies.length === 0 ? (
                <p>Chưa có phim.</p>
              ) : (
                <ul className="max-h-[32rem] divide-y divide-outline overflow-auto">
                  {movies.map((movie) => (
                    <li key={movie.id} className="grid grid-cols-[minmax(0,1fr)_3rem_auto] items-center gap-2 py-3 pr-2 sm:grid-cols-[minmax(0,1fr)_6rem_7rem] sm:gap-3">
                      <Link to={`/movies/${movie.slug}`} className="break-words hover:underline">
                        {movie.title}
                      </Link>
                      <span className="text-center text-sm text-subtle">{movie.ageRating}</span>
                      <AdminMovieEditor
                        movie={movie}
                        onSaved={refreshDashboard}
                        onDeleted={async () => {
                          if (movieId === movie.id) setMovieId('');
                          await refreshDashboard();
                        }}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <section hidden={section !== 'showtimes'} className="space-y-5">
          <form
            onSubmit={handleCreateShowtime}
            className="space-y-4 rounded-[16px] border border-outline bg-panel p-5"
          >
            <h2 className="text-lg font-semibold text-ink">Tạo suất chiếu</h2>
            {message && (
              <div className="rounded-[12px] border border-positive/40 bg-positive/10 p-3 text-sm text-positive">
                {message}
              </div>
            )}
            {error && (
              <div
                className="rounded-[12px] border border-negative/40 bg-negative/10 p-3 text-sm text-negative"
                role="alert"
              >
                {error}
              </div>
            )}
            <div>
              <label htmlFor="admin-movie" className="mb-1 block text-xs text-subtle">
                Phim
              </label>
              <select
                id="admin-movie"
                required
                value={movieId}
                onChange={(e) => {
                  setMovieId(e.target.value);
                  setHallId('');
                }}
                className="w-full rounded-[12px] border border-outline bg-raised px-3 py-2 text-sm text-ink"
              >
                <option value="">Chọn phim</option>
                {movies.map((movie) => (
                  <option key={movie.id} value={movie.id}>
                    {movie.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="admin-start" className="mb-1 block text-xs text-subtle">
                Giờ bắt đầu (giờ Việt Nam)
              </label>
              <input
                id="admin-start"
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => {
                  setStartsAt(e.target.value);
                  setHallId('');
                }}
                className="w-full rounded-[12px] border border-outline bg-raised px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="admin-hall" className="mb-1 block text-xs text-subtle">
                Rạp và phòng chiếu
              </label>
              <select
                id="admin-hall"
                required
                value={selectedHall}
                disabled={!availableHalls.length || creating}
                onChange={(e) => setHallId(e.target.value)}
                className="w-full rounded-[12px] border border-outline bg-raised px-3 py-2 text-sm text-ink"
              >
                <option value="">
                  {movieId && startIso ? 'Chọn phòng còn trống' : 'Chọn phim và giờ bắt đầu trước'}
                </option>
                {availableHalls.map((hall) => (
                  <option key={hall.id} value={hall.id}>
                    {hall.cinema.name} · {hall.name}
                  </option>
                ))}
              </select>
              {availability.isFetching && (
                <p role="status" className="mt-2 text-sm">
                  Đang kiểm tra lịch phòng…
                </p>
              )}
              {availabilityReady && availableHalls.length === 0 && (
                <p role="status" className="mt-2 text-sm">
                  Không có phòng trống. Hãy chọn giờ bắt đầu khác.
                </p>
              )}
              {availability.isError && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <p role="alert" className="text-sm">
                    Không thể kiểm tra lịch phòng.
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => availability.refetch()}>
                    Thử lại
                  </Button>
                </div>
              )}
            </div>
            <div>
              <label htmlFor="admin-price" className="mb-1 block text-xs text-subtle">
                Giá cơ bản (VND)
              </label>
              <input
                id="admin-price"
                type="number"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="w-full rounded-[12px] border border-outline bg-raised px-3 py-2 text-sm text-ink"
              />
            </div>
            <Button type="submit" loading={creating} disabled={!selectedHall}>
              Tạo suất chiếu
            </Button>
          </form>
          {dashboard.data && (
            <div className="overflow-x-auto rounded-2xl border border-outline bg-panel p-5">
              <h2 className="mb-3 text-lg font-semibold">25 suất chiếu sắp tới gần nhất</h2>
              {showtimes.length === 0 ? (
                <p>Chưa có suất chiếu sắp tới.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-subtle">
                    <tr>
                      <th className="p-2">Phim</th>
                      <th className="p-2">Rạp / phòng</th>
                      <th className="p-2">Giờ chiếu (VN)</th>
                      <th className="p-2">Giá cơ bản</th>
                      <th className="p-2">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {showtimes.map((showtime) => (
                      <tr key={showtime.id} className="border-t border-outline">
                        <td className="p-2">{showtime.movie.title}</td>
                        <td className="p-2">
                          {showtime.hall.cinema.name} · {showtime.hall.name}
                        </td>
                        <td className="p-2">{formatDate.format(new Date(showtime.startsAt))}</td>
                        <td className="p-2">{formatCurrency.format(showtime.basePrice)}</td>
                        <td className="p-2">
                          <CancelShowtimeButton
                            showtime={showtime}
                            onSaved={async () => {
                              await Promise.all([
                                refreshDashboard(),
                                queryClient.invalidateQueries({
                                  queryKey: ['admin-showtime-availability'],
                                }),
                              ]);
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
