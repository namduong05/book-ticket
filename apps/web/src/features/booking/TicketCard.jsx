import { formatDateTimeVN } from './formatDateTimeVN.js';
import { QRCodeSVG } from 'qrcode.react';
import { Badge } from '../../components/ui/index.js';

export function TicketCard({ booking }) {
  const showtime = booking.showtime || {};
  const movie = showtime.movie || booking.movie || {};
  const cinema = showtime.hall?.cinema || {};
  const hall = showtime.hall || {};

  return (
    <div className="overflow-hidden rounded-[20px] border border-outline bg-panel p-6">
      <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge tone="P">Đã thanh toán</Badge>
            {hall.format && <Badge tone={hall.format} />}
          </div>
          <h2 className="text-xl font-bold text-ink">{movie.title || 'Vé xem phim'}</h2>
          <p className="text-sm text-subtle">
            {cinema.name} {hall.name ? `· ${hall.name}` : ''}
          </p>
          {showtime.startsAt && (
            <p className="text-sm text-ink">
              Suất chiếu:{' '}
              {formatDateTimeVN(showtime.startsAt)}
            </p>
          )}
          <p className="text-sm text-subtle">
            Ghế:{' '}
            <span className="font-semibold text-gold-ink">
              {(booking.seats || []).map((s) => s.label).join(', ')}
            </span>
          </p>
          <p className="text-base font-bold text-ink">
            Tổng tiền: {booking.totalAmount?.toLocaleString('vi-VN')} ₫
          </p>
        </div>

        <div className="flex flex-col items-center gap-2 rounded-[16px] bg-white p-3">
          <QRCodeSVG value={booking.id} size={120} role="img" title="Mã QR vé xem phim" />
          <span className="font-mono text-[10px] text-slate-600">{booking.id.slice(0, 8)}</span>
        </div>
      </div>
    </div>
  );
}
