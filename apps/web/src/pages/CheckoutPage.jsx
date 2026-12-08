import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCountdown } from '../hooks/useCountdown.js';
import { apiFetch } from '../lib/api.js';

function formatTimer(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CheckoutPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const idempotencyKeyRef = useRef(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [expiredNotice, setExpiredNotice] = useState(false);

  const bookingQuery = useQuery({
    queryKey: ['booking', bookingId],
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
    onSuccess: () => {
      idempotencyKeyRef.current = null;
      navigate('/bookings');
    },
    onError: (err) => {
      if (err.status === 410) {
        idempotencyKeyRef.current = null;
        setExpiredNotice(true);
        setErrorMsg('Đơn giữ chỗ đã hết hạn. Vui lòng chọn lại ghế.');
        return;
      }
      if (err.status === 402) {
        // Payment failed at gateway -> allow retry with a new key
        idempotencyKeyRef.current = null;
        setErrorMsg('Thanh toán thất bại. Bạn có thể thử lại.');
        return;
      }
      // Network error or 5xx -> keep idempotencyKeyRef.current so retry reuses the same key
      setErrorMsg(err.message || 'Lỗi kết nối khi thanh toán. Vui lòng thử lại.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      }),
    onSuccess: () => {
      navigate('/events');
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Không thể huỷ đơn');
    },
  });

  if (bookingQuery.isLoading) {
    return <div className="text-sm text-slate-500">Đang tải thông tin thanh toán...</div>;
  }

  if (bookingQuery.error || !booking) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        Không tìm thấy đơn đặt vé.
      </div>
    );
  }

  const canPay = booking.status === 'PENDING' && !isExpired && !payMutation.isPending;

  return (
    <div className="mx-auto max-w-lg space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Thanh toán đơn vé</h1>
        {booking.status === 'PENDING' && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isExpired ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {isExpired ? 'Hết hạn' : `Còn ${formatTimer(remainingSeconds)}`}
          </span>
        )}
      </div>

      <div className="space-y-2 border-y border-slate-100 py-4 text-sm">
        <p className="font-medium text-slate-900">{booking.event?.name}</p>
        <p className="text-slate-600">
          Ghế: {(booking.seats || []).map((s) => s.label).join(', ')}
        </p>
        <p className="text-lg font-bold text-indigo-600">
          {booking.totalAmount.toLocaleString('vi-VN')} đ
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
          {errorMsg}
        </div>
      )}

      {isExpired ? (
        <Link
          to={booking.event?.id ? `/events/${booking.event.id}` : '/events'}
          className="block w-full rounded-md bg-slate-800 py-2.5 text-center text-sm font-medium text-white hover:bg-slate-900"
        >
          Quay lại chọn ghế
        </Link>
      ) : (
        <div className="flex gap-3">
          <button
            type="button"
            disabled={!canPay}
            onClick={() => {
              setErrorMsg('');
              payMutation.mutate();
            }}
            className="flex-1 rounded-md bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {payMutation.isPending ? 'Đang thanh toán...' : 'Thanh toán'}
          </button>
          {booking.status === 'PENDING' && (
            <button
              type="button"
              disabled={cancelMutation.isPending || payMutation.isPending}
              onClick={() => cancelMutation.mutate()}
              className="rounded-md border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Huỷ
            </button>
          )}
        </div>
      )}
    </div>
  );
}
