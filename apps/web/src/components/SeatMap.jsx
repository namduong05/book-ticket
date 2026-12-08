const STATUS_STYLES = {
  AVAILABLE: 'border-slate-300 bg-white text-slate-800 hover:border-indigo-500',
  HELD: 'cursor-not-allowed border-amber-300 bg-amber-100 text-amber-800',
  SOLD: 'cursor-not-allowed border-slate-300 bg-slate-200 text-slate-400 line-through',
  SELECTED: 'border-indigo-600 bg-indigo-600 text-white',
};

/**
 * Interactive seat map grouped by row.
 * @param {object} props
 * @param {Array<{ id: string, label: string, row: string, number: number, price: number, status: 'AVAILABLE' | 'HELD' | 'SOLD' }>} props.seats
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

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-slate-300 bg-white" />
          Trống
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-indigo-600 bg-indigo-600" />
          Đang chọn
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-amber-300 bg-amber-100" />
          Đang giữ
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3.5 w-3.5 rounded border border-slate-300 bg-slate-200" />
          Đã bán
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-4 rounded bg-slate-100 py-1.5 text-center text-xs font-medium tracking-widest text-slate-500 uppercase">
          Sân khấu
        </div>
        <div className="space-y-2">
          {Array.from(rowsMap.entries()).map(([row, rowSeats]) => (
            <div key={row} className="flex items-center gap-2">
              <span className="w-6 text-xs font-semibold text-slate-500">{row}</span>
              <div className="flex flex-wrap gap-1.5">
                {rowSeats.map((seat) => {
                  const isSelected = selectedSet.has(seat.id);
                  const isDisabled = seat.status === 'HELD' || seat.status === 'SOLD';
                  const visualKey = isSelected ? 'SELECTED' : seat.status;

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      disabled={isDisabled}
                      data-status={seat.status}
                      aria-pressed={isSelected}
                      onClick={() => onToggleSeat(seat.id)}
                      title={`${seat.label} — ${seat.price.toLocaleString('vi-VN')} đ (${seat.status})`}
                      className={`h-9 w-11 rounded border text-xs font-medium transition ${STATUS_STYLES[visualKey]}`}
                    >
                      {seat.label}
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
