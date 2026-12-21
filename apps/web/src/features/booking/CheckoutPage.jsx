import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { TicketCard } from './TicketCard.jsx';
import { Button, ErrorState, Skeleton } from '../../components/ui/index.js';
import { useCountdown } from './useCountdown.js';
import { apiFetch } from '../../lib/api.js';

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CheckoutPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const bookingKey = ['booking', bookingId];
  const idempotencyKeyRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [expiredNotice, setExpiredNotice] = useState(false);
  const [paidBooking, setPaidBooking] = useState(null);

  const bookingQuery = useQuery({
    queryKey: bookingKey,
    queryFn: () => apiFetch(`/api/bookings/${bookingId}`),
  });

  const booking = bookingQuery.data?.booking;
  const remainingSeconds = useCountdown(booking?.status === 'PENDING' ? booking.expiresAt : null);
  const isExpired =
    expiredNotice ||
    booking?.status === 'EXPIRED' ||
    (booking?.status === 'PENDING' && remainingSeconds <= 0);

  const payMutation = useMutation({
    mutationFn: async () => {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = crypto.randomUUID();
      }
      return apiFetch(`/api/bookings/${bookingId}/pay`, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({ simulate: 'success' }),
      });
    },
    onSuccess: (res) => {
      idempotencyKeyRef.current = null;
      const confirmed = { ...booking, ...res?.booking, status: 'CONFIRMED' };
      setPaidBooking(confirmed);
      queryClient.setQueryData(bookingKey, { booking: confirmed });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
    },
    onError: (err) => {
      if (err.status === 410) {
        idempotencyKeyRef.current = null;
        setExpiredNotice(true);
        setErrorMsg('Đơn giữ chỗ đã hết hạn. Vui lòng chọn lại ghế.');
        return;
      }
      if (err.status === 402) {
        idempotencyKeyRef.current = null;
        setErrorMsg('Thanh toán thất bại. Bạn có thể thử lại.');
        return;
      }
      setErrorMsg(err.message || 'Lỗi kết nối khi thanh toán. Vui lòng thử lại.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      }),
    onSuccess: ({ booking: cancelled }) => {
      queryClient.setQueryData(bookingKey, { booking: { ...booking, ...cancelled } });
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      navigate('/movies');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Không thể huỷ đơn');
    },
  });

  if (bookingQuery.isLoading) {
    return <Skeleton className="mx-auto h-64 max-w-lg" />;
  }

  if (bookingQuery.error || !booking) {
    return <ErrorState message="Không tìm thấy đơn đặt vé." onRetry={bookingQuery.refetch} />;
  }

  if (paidBooking || booking.status === 'CONFIRMED') {
    const finalBooking = paidBooking || booking;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold text-positive">Đặt vé thành công!</h1>
        <TicketCard booking={finalBooking} />
        <div className="flex gap-3">
          <Link to="/tickets">
            <Button>Xem vé của tôi</Button>
          </Link>
          <Link to="/movies">
            <Button variant="secondary">Tiếp tục xem phim</Button>
          </Link>
        </div>
      </div>
    );
  }

  const canPay = booking.status === 'PENDING' && !isExpired && !payMutation.isPending;

  return (
    <div className="mx-auto max-w-lg space-y-5 rounded-[20px] border border-outline bg-panel p-6 shadow-xl">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-ink">Thanh toán đơn vé</h1>
        {booking.status === 'PENDING' && (
          <span
            aria-live={remainingSeconds <= 60 ? 'assertive' : 'off'}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isExpired
                ? 'bg-negative/20 text-negative-strong'
                : 'bg-[#F5B301]/20 text-gold-ink'
            }`}
          >
            {isExpired ? 'Hết hạn' : `Còn ${formatTimer(remainingSeconds)}`}
          </span>
        )}
      </div>

      <div className="space-y-2 border-y border-outline py-4 text-sm">
        <p className="font-semibold text-ink">
          {booking.showtime?.movie?.title || booking.event?.name || 'Suất chiếu'}
        </p>
        <p className="text-subtle">
          Ghế: {(booking.seats || []).map((s) => s.label).join(', ')}
        </p>
        <p className="text-lg font-extrabold text-gold-ink">
          {booking.totalAmount.toLocaleString('vi-VN')} ₫
        </p>
      </div>

      {errorMsg && (
        <div
          className="rounded-[12px] border border-negative/40 bg-negative/10 p-3 text-sm text-negative"
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      {isExpired ? (
        <Link
          to={booking.showtime?.id ? `/showtimes/${booking.showtime.id}` : '/movies'}
          className="block w-full"
        >
          <Button variant="secondary" className="w-full">
            Quay lại chọn ghế
          </Button>
        </Link>
      ) : (
        <div className="flex gap-3">
          <Button
            disabled={!canPay}
            loading={payMutation.isPending}
            onClick={() => {
              setErrorMsg('');
              payMutation.mutate();
            }}
            className="flex-1"
          >
            {payMutation.isPending ? 'Đang thanh toán...' : 'Thanh toán'}
          </Button>
          {booking.status === 'PENDING' && (
            <Button
              variant="secondary"
              disabled={cancelMutation.isPending || payMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Huỷ
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
