import { AlertTriangle } from 'lucide-react';
import { Button } from './Button.jsx';

export function ErrorState({ message = 'Đã xảy ra lỗi khi tải dữ liệu.', onRetry }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-[16px] border border-[#E5484D]/40 bg-[#131722] px-6 py-8 text-center"
    >
      <AlertTriangle className="mb-2 h-7 w-7 text-[#E5484D]" aria-hidden="true" />
      <p className="text-sm text-[#F3F4F8]">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          Thử lại
        </Button>
      )}
    </div>
  );
}
