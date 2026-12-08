import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api.js';

const STATUS_BADGE = {
  PENDING: 'bg-amber-100 text-amber-800',
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
  EXPIRED: 'bg-red-100 text-red-700',
};

export function BookingsPage() {
  const { data, isLoading, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ['my-bookings'],
      queryFn: ({ pageParam }) => {
        const qs = pageParam ? `?limit=10&cursor=${encodeURIComponent(pageParam)}` : '?limit=10';
        return apiFetch(`/api/bookings${qs}`);
      },
      initialPageParam: null,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    });

  if (isLoading) {
    return <div className="text-sm text-slate-500">Đang tải danh sách vé...</div>;
  }

  if (error) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        Không thể tải danh sách vé: {error.message}
      </div>
    );
  }

  const items = data?.pages.flatMap((p) => p.items) || [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Vé của tôi</h1>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Bạn chưa có đơn đặt vé nào.</p>
      ) : (
        <div className="space-y-3">
          {items.map((b) => (
            <div
              key={b.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">{b.event?.name}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      STATUS_BADGE[b.status] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
                <p className="text-sm text-slate-600">
                  Ghế: {(b.seats || []).map((s) => s.label).join(', ')} ·{' '}
                  {b.totalAmount.toLocaleString('vi-VN')} đ
                </p>
              </div>
              {b.status === 'PENDING' && (
                <Link
                  to={`/checkout/${b.id}`}
                  className="rounded-md bg-indigo-600 px-3 py-1.5 text-center text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Thanh toán ngay
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      {hasNextPage && (
        <button
          type="button"
          disabled={isFetchingNextPage}
          onClick={() => fetchNextPage()}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {isFetchingNextPage ? 'Đang tải...' : 'Tải thêm'}
        </button>
      )}
    </div>
  );
}
