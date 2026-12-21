import { Film } from 'lucide-react';

export function EmptyState({ title = 'Không có dữ liệu', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[16px] border border-outline bg-panel px-6 py-10 text-center">
      <Film className="mb-3 h-8 w-8 text-subtle" aria-hidden="true" />
      <p className="text-base font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-subtle">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
