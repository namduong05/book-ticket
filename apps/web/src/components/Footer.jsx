import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-[#262C3F] bg-[#0B0D12] py-8 text-sm text-[#9AA3B8]">
      <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
        <div className="space-y-2">
          <p>© 2026 BookTickets Cinema. Hệ thống đặt vé chống đặt trùng.</p>
          <section aria-label="Ghi nguồn dữ liệu phim" className="flex items-center gap-3 text-xs">
            <a href="https://www.themoviedb.org">
              <img
                src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
                alt="TMDB"
                width="42"
                height="30"
              />
            </a>
            <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
          </section>
        </div>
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
