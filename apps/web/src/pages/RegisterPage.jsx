import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/index.js';
import { useAuth } from '../lib/auth.jsx';

export function RegisterPage() {
  const { register, login } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({ name, email, password });
      await login({ email, password });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Đăng ký thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-[16px] border border-[#262C3F] bg-[#131722] p-6 shadow-xl">
      <h1 className="mb-4 text-xl font-bold text-[#F3F4F8]">Đăng ký tài khoản</h1>
      {error && (
        <div
          className="mb-4 rounded-[12px] border border-[#E5484D]/40 bg-[#E5484D]/10 p-3 text-sm text-[#E5484D]"
          role="alert"
        >
          {error}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-[#9AA3B8]" htmlFor="name">
            Họ tên
          </label>
          <input
            id="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2.5 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-[#9AA3B8]" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2.5 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-[#9AA3B8]" htmlFor="password">
            Mật khẩu (tối thiểu 8 ký tự)
          </label>
          <input
            id="password"
            type="password"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2.5 text-sm text-[#F3F4F8] focus:border-[#F5B301] focus:outline-none"
          />
        </div>
        <Button type="submit" loading={submitting} className="w-full">
          {submitting ? 'Đang tạo tài khoản...' : 'Đăng ký'}
        </Button>
      </form>
      <p className="mt-4 text-center text-sm text-[#9AA3B8]">
        Đã có tài khoản?{' '}
        <Link to="/login" className="font-medium text-[#F5B301] hover:underline">
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
