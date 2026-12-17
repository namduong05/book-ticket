import { Link } from 'react-router-dom';

function formatTimeVN(iso) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function ShowtimeButton({ slot }) {
  const { showtimeId, startsAt, basePrice, availableSeats, totalSeats, bookable } = slot;
  const ratio = totalSeats > 0 ? availableSeats / totalSeats : 0;

  let fillLabel = `Còn ${availableSeats}`;
  let fillColor = 'text-[#30A46C]';
  if (availableSeats === 0) {
    fillLabel = 'Hết vé';
    fillColor = 'text-[#E5484D]';
  } else if (ratio <= 0.2) {
    fillLabel = 'Sắp hết';
    fillColor = 'text-[#F5B301]';
  }

  const disabled = !bookable || availableSeats === 0;

  if (disabled) {
    return (
      <button
        type="button"
        disabled
        aria-label={`Suất ${formatTimeVN(startsAt)} — ${fillLabel}`}
        className="min-h-[44px] min-w-[96px] cursor-not-allowed rounded-[12px] border border-[#262C3F] bg-[#131722] px-3 py-2 text-left opacity-50"
      >
        <div className="text-sm font-bold text-[#9AA3B8]">{formatTimeVN(startsAt)}</div>
        <div className={`text-[11px] font-medium ${fillColor}`}>{fillLabel}</div>
      </button>
    );
  }

  return (
    <Link
      to={`/showtimes/${showtimeId}`}
      className="inline-flex min-h-[44px] min-w-[96px] flex-col justify-center rounded-[12px] border border-[#262C3F] bg-[#1B2030] px-3 py-2 transition hover:border-[#F5B301]"
    >
      <span className="text-sm font-bold text-[#F3F4F8]">{formatTimeVN(startsAt)}</span>
      <span className="text-[11px] text-[#9AA3B8]">
        {basePrice.toLocaleString('vi-VN')} ₫ · <span className={fillColor}>{fillLabel}</span>
      </span>
    </Link>
  );
}
