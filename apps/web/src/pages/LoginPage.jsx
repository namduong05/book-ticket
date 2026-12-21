import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PasswordInput } from '../components/PasswordInput.jsx';
import { Button } from '../components/ui/index.js';
import { useAuth } from '../lib/auth.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      navigate(user.role === 'ADMIN' ? '/admin' : from, { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-[16px] border border-outline bg-panel p-6 shadow-xl">
      <h1 className="mb-4 text-xl font-bold text-ink">Đăng nhập</h1>
      {error && (
        <div
          className="mb-4 rounded-[12px] border border-negative/40 bg-negative/10 p-3 text-sm text-negative"
          role="alert"
        >
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-subtle" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-[12px] border border-outline bg-raised px-3 py-2.5 text-sm text-ink focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-subtle" htmlFor="password">
            Mật khẩu
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" loading={submitting} className="w-full">
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-subtle">
        Chưa có tài khoản?{' '}
        <Link to="/register" className="font-medium text-gold-ink hover:underline">
          Đăng ký ngay
        </Link>
      </p>
    </div>
  );
}
