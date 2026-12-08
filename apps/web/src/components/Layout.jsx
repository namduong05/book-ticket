import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link to="/events" className="text-lg font-bold tracking-tight text-indigo-600">
            TicketRush
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/events" className="text-slate-600 hover:text-slate-900">
              Sự kiện
            </Link>
            {user ? (
              <>
                <Link to="/bookings" className="text-slate-600 hover:text-slate-900">
                  Vé của tôi
                </Link>
                <span className="hidden text-slate-500 sm:inline">{user.name}</span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100"
                >
                  Đăng xuất
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-slate-600 hover:text-slate-900">
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
