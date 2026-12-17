import clsx from 'clsx';

const STATUS_STYLES = {
  AVAILABLE: 'border-[#262C3F] bg-[#1B2030] text-[#F3F4F8] hover:border-[#F5B301]',
  VIP: 'border-[#F5B301]/60 bg-[#1B2030] text-[#F5B301] hover:border-[#F5B301]',
  HELD: 'cursor-not-allowed border-[#262C3F] bg-[#262C3F]/50 text-[#9AA3B8] opacity-60',
  SOLD: 'cursor-not-allowed border-[#262C3F] bg-[#0B0D12] text-[#9AA3B8]/50 line-through',
  SELECTED: 'border-[#F5B301] bg-[#F5B301] text-[#1A1300] font-bold',
};

/**
 * Interactive cinema seat map grouped by row with keyboard arrow navigation.
 * @param {object} props
 * @param {Array<{ id: string, label: string, row: string, number: number, type?: 'STANDARD' | 'VIP' | 'COUPLE', price: number, status: 'AVAILABLE' | 'HELD' | 'SOLD' }>} props.seats
 * @param {string[]} props.selectedIds
 * @param {(seatId: string) => void} props.onToggleSeat
 */
export function SeatMap({ seats, selectedIds, onToggleSeat }) {
  const selectedSet = new Set(selectedIds);

  const rowsMap = new Map();
  for (const seat of seats) {
    if (!rowsMap.has(seat.row)) {
      rowsMap.set(seat.row, []);
    }
    rowsMap.get(seat.row).push(seat);
  }

  function handleKeyDown(e, currentSeatId) {
    const buttons = Array.from(
      e.currentTarget.closest('[data-seat-grid]')?.querySelectorAll('button[data-seat-id]') || []
    );
    const idx = buttons.findIndex((b) => b.dataset.seatId === currentSeatId);
    if (idx === -1) return;

    if (e.key === 'ArrowRight' && idx + 1 < buttons.length) {
      e.preventDefault();
      buttons[idx + 1].focus();
    } else if (e.key === 'ArrowLeft' && idx - 1 >= 0) {
      e.preventDefault();
      buttons[idx - 1].focus();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-4 text-xs text-[#9AA3B8]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-[#262C3F] bg-[#1B2030]" />
          Thường
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-[#F5B301]/60 bg-[#1B2030]" />
          VIP
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-[#F5B301] bg-[#F5B301]" />
          Đang chọn
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-[#262C3F] bg-[#262C3F]/50" />
          Đang giữ
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-[#262C3F] bg-[#0B0D12]" />
          Đã bán (X)
        </span>
      </div>

      <div
        data-seat-grid
        className="overflow-x-auto rounded-[16px] border border-[#262C3F] bg-[#131722] p-4 sm:p-6"
      >
        <div className="mx-auto mb-6 max-w-md rounded-t-full border-t-4 border-[#F5B301]/70 bg-[#1B2030] py-1.5 text-center text-xs font-semibold tracking-widest text-[#9AA3B8] uppercase">
          Màn hình
        </div>
        <div className="space-y-2">
          {Array.from(rowsMap.entries()).map(([row, rowSeats]) => (
            <div key={row} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-xs font-bold text-[#9AA3B8]">{row}</span>
              <div className="flex gap-1.5">
                {rowSeats.map((seat) => {
                  const isSelected = selectedSet.has(seat.id);
                  const isDisabled = seat.status === 'HELD' || seat.status === 'SOLD';
                  const isCouple = seat.type === 'COUPLE';
                  let visualKey = seat.status;
                  if (isSelected) visualKey = 'SELECTED';
                  else if (seat.status === 'AVAILABLE' && seat.type === 'VIP') visualKey = 'VIP';

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={isDisabled}
                      data-seat-id={seat.id}
                      data-status={seat.status}
                      data-type={seat.type || 'STANDARD'}
                      aria-pressed={isSelected}
                      aria-label={`Ghế ${seat.label}${isCouple ? ' (Đôi)' : ''} - ${seat.price.toLocaleString('vi-VN')} ₫ - ${seat.status}`}
                      onClick={() => onToggleSeat(seat.id)}
                      onKeyDown={(e) => handleKeyDown(e, seat.id)}
                      className={clsx(
                        'h-9 rounded-[8px] border text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-[#F5B301]',
                        isCouple ? 'w-[92px]' : 'w-11',
                        STATUS_STYLES[visualKey]
                      )}
                    >
                      {seat.status === 'SOLD' ? '✕' : seat.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
