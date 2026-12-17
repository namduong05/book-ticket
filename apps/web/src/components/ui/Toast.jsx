import clsx from 'clsx';
import { X } from 'lucide-react';

export function Toast({ message, tone = 'info', onClose }) {
  if (!message) return null;
  const tones = {
    info: 'border-[#262C3F] bg-[#1B2030] text-[#F3F4F8]',
    success: 'border-[#30A46C]/50 bg-[#131722] text-[#30A46C]',
    error: 'border-[#E5484D]/50 bg-[#131722] text-[#E5484D]',
  };
  return (
    <div
      role="status"
      aria-live="polite"
      className={clsx(
        'fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-[12px] border px-4 py-3 text-sm shadow-lg',
        tones[tone] || tones.info
      )}
    >
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo"
          className="text-[#9AA3B8] hover:text-[#F3F4F8]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
