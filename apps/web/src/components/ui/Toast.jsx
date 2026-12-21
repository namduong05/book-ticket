import clsx from 'clsx';
import { X } from 'lucide-react';

export function Toast({ message, tone = 'info', onClose }) {
  if (!message) return null;
  const tones = {
    info: 'border-outline bg-raised text-ink',
    success: 'border-positive/50 bg-panel text-positive',
    error: 'border-negative/50 bg-panel text-negative',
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
          className="text-subtle hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
