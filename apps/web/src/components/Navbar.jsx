import { ThemeToggle } from './ThemeToggle.jsx';
import { useQueryClient } from '@tanstack/react-query';
import { Film } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { CitySelect } from './CitySelect.jsx';
import { SearchBox } from './SearchBox.jsx';
import { Avatar, Button } from './ui/index.js';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleLogout() {
    try {
      await logout();
    } finally {
      queryClient.removeQueries({ queryKey: ['booking'] });
      queryClient.removeQueries({ queryKey: ['my-tickets'] });
      navigate('/login');
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-outline bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-ink">
            <Film className="h-5 w-5 text-gold-ink" aria-hidden="true" />
            <span>
              <span className="text-gold-ink">Book</span>Tickets
            </span>
          </Link>
          <CitySelect />
          <nav aria-label="Điều hướng chính" className="hidden items-center gap-4 text-sm md:flex">
            <Link to="/movies" className="text-subtle hover:text-ink">
              Phim
            </Link>
            <Link to="/cinemas" className="text-subtle hover:text-ink">
              Rạp
            </Link>
            {user && (
              <Link to="/tickets" className="text-subtle hover:text-ink">
                Vé của tôi
              </Link>
            )}
            {user?.role === 'ADMIN' && <Link to="/admin">Quản trị</Link>}
          </nav>
        </div>

        <div className="flex flex-1 items-center justify-end gap-3">
          <ThemeToggle />
          <div className="hidden sm:block sm:w-56">
            <SearchBox />
          </div>
          {user ? (
            <div className="flex items-center gap-2">
              <Link to="/tickets" aria-label="Vé của tôi" className="flex items-center gap-2 text-sm text-ink md:hidden">
                <Avatar name={user.name} />
              </Link>
              <div className="hidden items-center gap-2 md:flex">
                <Avatar name={user.name} />
                <span className="text-sm text-subtle">{user.name}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={handleLogout}>
                Đăng xuất
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="rounded-[10px] px-3 py-1.5 text-sm font-medium text-subtle hover:text-ink"
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="rounded-[10px] bg-[#F5B301] px-3 py-1.5 text-sm font-semibold text-[#1A1300] hover:bg-[#ffc11a]"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
