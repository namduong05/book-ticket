import { formatDateTimeVN } from './formatDateTimeVN.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { SeatMap } from '../../components/SeatMap.jsx';
import { Badge, Button, ErrorState, Skeleton } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

const MAX_SEATS = 8;

const connectSocket = () => io();

export function ShowtimePage({ createSocket = connectSocket }) {
  const { id: showtimeId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { user, loading } = useAuth();

  const [selectedIds, setSelectedIds] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [liveNotice, setLiveNotice] = useState('');

  const showtimeQuery = useQuery({
    queryKey: ['showtime', showtimeId],
    queryFn: () => apiFetch(`/api/showtimes/${showtimeId}`),
  });

  const seatsQuery = useQuery({
    queryKey: ['showtime-seats', showtimeId],
    queryFn: () => apiFetch(`/api/showtimes/${showtimeId}/seats`),
  });

  useEffect(() => {
    if (!showtimeId) return undefined;
    const socket = createSocket();
    socket.emit('showtime:join', { showtimeId });

    const handleSeatsUpdate = (payload) => {
      if (payload?.showtimeId !== showtimeId) return;
      const updatedSet = new Set(payload.seatIds || []);
      queryClient.setQueryData(['showtime-seats', showtimeId], (old) => {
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
      setLiveNotice(`Cập nhật ${payload.seatIds?.length || 0} ghế: ${payload.status}`);
    };

    socket.on('seats:update', handleSeatsUpdate);

    return () => {
      socket.emit('showtime:leave', { showtimeId });
      socket.off('seats:update', handleSeatsUpdate);
      socket.disconnect();
    };
  }, [showtimeId, queryClient, createSocket]);

  const holdMutation = useMutation({
    mutationFn: (seatIds) =>
      apiFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ showtimeId, seatIds }),
      }),
    onSuccess: (booking) => {
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] });
      navigate(`/checkout/${booking.id}`);
    },
    onError: async (err, attemptedIds) => {
      setErrorMsg(err.message || 'Không thể giữ chỗ');
      if (err.status === 409) {
        setSelectedIds([]);
        const { data } = await seatsQuery.refetch();
        const conflicts = data?.seats.filter(
          (seat) => attemptedIds.includes(seat.id) && seat.status !== 'AVAILABLE'
        );
        if (err.code === 'SEAT_UNAVAILABLE' && conflicts?.length) {
          setErrorMsg(`Ghế không còn trống: ${conflicts.map(({ label }) => label).join(', ')}.`);
        }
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
      navigate('/login', { state: { from: location } });
      return;
    }
    if (selectedIds.length === 0) return;
    setErrorMsg('');
    holdMutation.mutate(selectedIds);
  }

  if (showtimeQuery.isLoading || seatsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton variant="row" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (showtimeQuery.error || seatsQuery.error || !showtimeQuery.data?.showtime) {
    return (
      <ErrorState
        message="Không thể tải thông tin suất chiếu."
        onRetry={() => {
          showtimeQuery.refetch();
          seatsQuery.refetch();
        }}
      />
    );
  }

  const showtime = showtimeQuery.data.showtime;
  const seats = seatsQuery.data.seats || [];
  const selectedSeats = seats.filter((s) => selectedIds.includes(s.id));
  const totalAmount = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="space-y-6 pb-24 sm:pb-6">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={showtime.movie.ageRating} />
          <Badge tone={showtime.hall.format} />
          <span className="text-xs text-[#9AA3B8]">{showtime.audio}</span>
        </div>
        <h1 className="text-2xl font-bold text-[#F3F4F8]">{showtime.movie.title}</h1>
        <p className="text-sm text-[#9AA3B8]">
          {showtime.hall.cinema.name} · {showtime.hall.name} · {formatDateTimeVN(showtime.startsAt)}
        </p>
      </div>

      <div className="sr-only" aria-live="polite">
        {liveNotice}
      </div>

      {errorMsg && (
        <div
          className="rounded-[12px] border border-[#E5484D]/40 bg-[#E5484D]/10 p-3 text-sm text-[#E5484D]"
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      <SeatMap seats={seats} selectedIds={selectedIds} onToggleSeat={handleToggleSeat} />

      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-4 border-t border-[#262C3F] bg-[#131722]/95 px-4 py-3 backdrop-blur sm:static sm:rounded-[16px] sm:border sm:p-4">
        <div>
          <p className="text-xs text-[#9AA3B8] sm:text-sm">
            Đã chọn: <span className="font-semibold text-[#F3F4F8]">{selectedSeats.length}</span>{' '}
            ghế {selectedSeats.length > 0 && `(${selectedSeats.map((s) => s.label).join(', ')})`}
          </p>
          <p className="text-lg font-extrabold text-[#F5B301]">
            {totalAmount.toLocaleString('vi-VN')} ₫
          </p>
        </div>
        <Button
          disabled={loading || selectedIds.length === 0}
          loading={holdMutation.isPending}
          onClick={handleHold}
        >
          {holdMutation.isPending ? 'Đang giữ chỗ...' : 'Giữ chỗ'}
        </Button>
      </div>
    </div>
  );
}
