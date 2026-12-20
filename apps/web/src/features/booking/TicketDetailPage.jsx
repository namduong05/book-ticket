import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { TicketCard } from './TicketCard.jsx';
import { Button, ErrorState, Skeleton } from '../../components/ui/index.js';
import { apiFetch } from '../../lib/api.js';

export function TicketDetailPage() {
  const { bookingId } = useParams();

  const query = useQuery({
    queryKey: ['booking', bookingId],
    queryFn: () => apiFetch(`/api/bookings/${bookingId}`),
  });

  if (query.isLoading) {
    return <Skeleton className="mx-auto h-56 max-w-2xl" />;
  }

  if (query.error || query.data?.booking?.status !== 'CONFIRMED') {
    return <ErrorState message="Không tìm thấy thông tin vé." onRetry={query.refetch} />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-[#F3F4F8]">Chi tiết vé</h1>
        <Link to="/tickets">
          <Button variant="secondary" size="sm">
            ← Vé của tôi
          </Button>
        </Link>
      </div>
      <TicketCard booking={query.data.booking} />
    </div>
  );
}
