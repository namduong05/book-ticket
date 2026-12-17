import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#262C3F] bg-[#0B0D12] py-8 text-sm text-[#9AA3B8]">
      <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
        <p>© 2026 TicketRush Cinema. Hệ thống đặt vé chống đặt trùng.</p>
        <div className="flex gap-4">
          <Link to="/movies" className="hover:text-[#F3F4F8]">
            Phim đang chiếu
          </Link>
          <Link to="/cinemas" className="hover:text-[#F3F4F8]">
            Hệ thống rạp
          </Link>
          <Link to="/tickets" className="hover:text-[#F3F4F8]">
            Vé của tôi
          </Link>
        </div>
      </div>
    </footer>
  );
}
