import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { SeatMap } from '../components/SeatMap.jsx';
import { apiFetch } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';

const MAX_SEATS = 6;

export function EventDetailPage({ createSocket = () => io() }) {
  const { id: eventId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [selectedIds, setSelectedIds] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');

  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    queryFn: () => apiFetch(`/api/events/${eventId}`),
  });

  const seatsQuery = useQuery({
    queryKey: ['event-seats', eventId],
    queryFn: () => apiFetch(`/api/events/${eventId}/seats`),
  });

  useEffect(() => {
    if (!eventId) return undefined;
    const socket = createSocket();
    socket.emit('event:join', { eventId });

    const handleSeatsUpdate = (payload) => {
      if (payload?.eventId !== eventId) return;
      const updatedSet = new Set(payload.seatIds || []);
      queryClient.setQueryData(['event-seats', eventId], (old) => {
        if (!old?.seats) return old;
        return {
          ...old,
          seats: old.seats.map((seat) =>
            updatedSet.has(seat.id) ? { ...seat, status: payload.status } : seat
          ),
        };
      });
      if (payload.status !== 'AVAILABLE') {
        setSelectedIds((prev) => prev.filter((id) => !updatedSet.has(id)));
      }
    };

    socket.on('seats:update', handleSeatsUpdate);

    return () => {
      socket.emit('event:leave', { eventId });
      socket.off('seats:update', handleSeatsUpdate);
      socket.disconnect();
    };
  }, [eventId, queryClient, createSocket]);

  const holdMutation = useMutation({
    mutationFn: (seatIds) =>
      apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ eventId, seatIds }),
      }),
    onSuccess: (booking) => {
      navigate(`/checkout/${booking.id}`, { state: { booking } });
    },
    onError: (err) => {
      setErrorMsg(err.message || 'Không thể giữ chỗ');
      if (err.status === 409) {
        setSelectedIds([]);
        queryClient.invalidateQueries({ queryKey: ['event-seats', eventId] });
      }
    },
  });

  function handleToggleSeat(seatId) {
    setErrorMsg('');
    setSelectedIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= MAX_SEATS) {
        setErrorMsg(`Chỉ được chọn tối đa ${MAX_SEATS} ghế mỗi lần đặt`);
        return prev;
      }
      return [...prev, seatId];
    });
  }

  function handleHold() {
    if (!user) {
      navigate('/login');
      return;
    }
    if (selectedIds.length === 0) return;
    setErrorMsg('');
    holdMutation.mutate(selectedIds);
  }

  if (eventQuery.isLoading || seatsQuery.isLoading) {
    return <div className="text-sm text-slate-500">Đang tải sơ đồ ghế...</div>;
  }

  if (eventQuery.error || seatsQuery.error) {
    return (
      <div className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        Không thể tải thông tin sự kiện.
      </div>
    );
  }

  const event = eventQuery.data.event;
  const seats = seatsQuery.data.seats || [];
  const selectedSeats = seats.filter((s) => selectedIds.includes(s.id));
  const totalAmount = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{event.name}</h1>
        <p className="text-sm text-slate-600">
          {event.venue} · {new Date(event.startsAt).toLocaleString('vi-VN')}
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
          {errorMsg}
        </div>
      )}

      <SeatMap seats={seats} selectedIds={selectedIds} onToggleSeat={handleToggleSeat} />

      <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-slate-600">
            Đã chọn: <span className="font-semibold text-slate-900">{selectedSeats.length}</span>{' '}
            ghế {selectedSeats.length > 0 && `(${selectedSeats.map((s) => s.label).join(', ')})`}
          </p>
          <p className="text-lg font-bold text-indigo-600">
            {totalAmount.toLocaleString('vi-VN')} đ
          </p>
        </div>
        <button
          type="button"
          disabled={selectedIds.length === 0 || holdMutation.isPending}
          onClick={handleHold}
          className="w-full rounded-md bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 sm:w-auto"
        >
          {holdMutation.isPending ? 'Đang giữ chỗ...' : 'Giữ chỗ'}
        </button>
      </div>
    </div>
  );
}
