import { Film } from 'lucide-react';

export function EmptyState({ title = 'Không có dữ liệu', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[16px] border border-[#262C3F] bg-[#131722] px-6 py-10 text-center">
      <Film className="mb-3 h-8 w-8 text-[#9AA3B8]" aria-hidden="true" />
      <p className="text-base font-semibold text-[#F3F4F8]">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-[#9AA3B8]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
