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
      className="grid size-7 shrink-0 place-items-center rounded text-[#9AA3B8] hover:text-[#F3F4F8] focus-visible:outline-2 focus-visible:outline-[#F5B301] disabled:opacity-50"
    >
      {searching ? <Spinner /> : <X className="size-4" aria-hidden="true" />}
    </button>
  );
}
