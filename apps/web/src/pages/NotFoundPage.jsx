import { Link } from 'react-router-dom';
import { Button } from '../components/ui/index.js';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="text-5xl font-extrabold text-[#F5B301]">404</p>
      <h1 className="mt-2 text-2xl font-bold">Không tìm thấy trang</h1>
      <p className="mt-1 text-sm text-[#9AA3B8]">Trang bạn đang tìm không tồn tại hoặc đã bị di chuyển.</p>
      <Link to="/" className="mt-6">
        <Button>Về trang chủ</Button>
      </Link>
    </div>
  );
}
