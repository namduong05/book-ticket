import { X } from 'lucide-react';
import { Spinner } from './ui/index.js';

export function ClearSearchButton({ searching, onClear, disabled }) {
  return (
    <button
      type="button"
      aria-label="Xóa tìm kiếm"
      title="Xóa tìm kiếm"
      onClick={onClear}
      disabled={disabled}
      className="grid size-7 shrink-0 place-items-center rounded text-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-[#F5B301] disabled:opacity-50"
    >
      {searching ? <Spinner /> : <X className="size-4" aria-hidden="true" />}
    </button>
  );
}
