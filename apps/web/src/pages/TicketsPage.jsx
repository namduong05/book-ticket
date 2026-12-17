import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ReviewModal } from '../components/ReviewModal.jsx';
import { Badge, Button, EmptyState, ErrorState, Skeleton, Tabs } from '../components/ui/index.js';
import { apiFetch } from '../lib/api.js';

const STATUS_LABEL = {
  PENDING: 'Chờ thanh toán',
  CONFIRMED: 'Đã thanh toán',
  CANCELLED: 'Đã huỷ',
  EXPIRED: 'Hết hạn',
};

function formatDateTimeVN(iso) {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function TicketsPage() {
  const queryClient = useQueryClient();
  const [scope, setScope] = useState('upcoming');
  const [reviewTarget, setReviewTarget] = useState(null);

  const query = useInfiniteQuery({
    queryKey: ['my-tickets', scope],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ scope, limit: '10' });
      if (pageParam) qs.set('cursor', pageParam);
      return apiFetch(`/api/bookings?${qs.toString()}`);
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const items = query.data?.pages.flatMap((p) => p.items || []) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <h1 className="text-2xl font-bold text-[#F3F4F8]">Vé của tôi</h1>
        <Tabs
          value={scope}
          onChange={setScope}
          tabs={[
            { value: 'upcoming', label: 'Sắp tới' },
            { value: 'past', label: 'Đã xem' },
          ]}
        />
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : query.error ? (
        <ErrorState
          message={query.error.message || 'Không thể tải danh sách vé.'}
          onRetry={query.refetch}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={scope === 'upcoming' ? 'Bạn chưa có vé sắp tới' : 'Bạn chưa có vé đã xem'}
          description="Khám phá các bộ phim đang chiếu và đặt vé ngay."
          action={
            <Link to="/movies">
              <Button>Khám phá phim</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((b) => {
            const movie = b.showtime?.movie || {};
            const cinema = b.showtime?.hall?.cinema || {};
            const hall = b.showtime?.hall || {};

            return (
              <div
                key={b.id}
                className="flex flex-col justify-between gap-4 rounded-[16px] border border-[#262C3F] bg-[#131722] p-4 sm:flex-row sm:items-center"
              >
                <div className="flex gap-4">
                  {movie.posterUrl && (
                    <img
                      src={movie.posterUrl}
                      alt={movie.title || 'Poster'}
                      loading="lazy"
                      className="aspect-[2/3] w-16 shrink-0 rounded-[10px] object-cover"
                    />
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#F3F4F8]">{movie.title || 'Đơn đặt vé'}</span>
                      <Badge>{STATUS_LABEL[b.status] || b.status}</Badge>
                    </div>
                    <p className="text-xs text-[#9AA3B8]">
                      {cinema.name} {hall.name ? `· ${hall.name}` : ''}
                      {b.showtime?.startsAt ? ` · ${formatDateTimeVN(b.showtime.startsAt)}` : ''}
                    </p>
                    <p className="text-sm text-[#9AA3B8]">
                      Ghế: {(b.seats || []).map((s) => s.label).join(', ')} ·{' '}
                      <span className="font-semibold text-[#F5B301]">
                        {b.totalAmount.toLocaleString('vi-VN')} ₫
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {b.status === 'PENDING' && (
                    <Link to={`/checkout/${b.id}`}>
                      <Button size="sm">Thanh toán ngay</Button>
                    </Link>
                  )}
                  {b.status === 'CONFIRMED' && (
                    <Link to={`/tickets/${b.id}`}>
                      <Button variant="secondary" size="sm">
                        Xem vé QR
                      </Button>
                    </Link>
                  )}
                  {scope === 'past' && b.reviewable && !b.alreadyReviewed && movie.slug && (
                    <Button size="sm" onClick={() => setReviewTarget({ slug: movie.slug })}>
                      Đánh giá
                    </Button>
                  )}
                  {scope === 'past' && b.alreadyReviewed && (
                    <Badge tone="P">Đã đánh giá</Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            loading={query.isFetchingNextPage}
            onClick={() => query.fetchNextPage()}
          >
            Tải thêm
          </Button>
        </div>
      )}

      {reviewTarget && (
        <ReviewModal
          open={Boolean(reviewTarget)}
          onClose={() => setReviewTarget(null)}
          movieSlug={reviewTarget.slug}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ['my-tickets', 'past'] });
          }}
        />
      )}
    </div>
  );
}
