import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api.js';

export function EventsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['events'],
    queryFn: () => apiFetch('/api/events'),
  });

  if (isLoading) {
    return <div className="text-sm text-slate-500">Đang tải danh sách sự kiện...</div>;
  }

  if (error) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        Không thể tải sự kiện: {error.message}
      </div>
    );
  }

  const events = data?.events || [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Sự kiện sắp diễn ra</h1>
      {events.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có sự kiện nào.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {events.map((event) => (
            <Link
              key={event.id}
              to={`/events/${event.id}`}
              className="block rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-400"
            >
              <h2 className="text-lg font-semibold text-slate-900">{event.name}</h2>
              <p className="mt-1 text-sm text-slate-600">{event.venue}</p>
              <p className="mt-2 text-xs text-slate-500">
                {new Date(event.startsAt).toLocaleString('vi-VN')}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
