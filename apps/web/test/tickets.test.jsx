import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TicketsPage } from '../src/features/booking/TicketsPage.jsx';

describe('TicketsPage (C11)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function renderTickets() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <TicketsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it('switches between upcoming and past tabs, hides review on upcoming, and shows review/reviewed on past', async () => {
    const fetchMock = vi.fn((url) => {
      if (url.includes('scope=upcoming')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: 'b1',
                  status: 'CONFIRMED',
                  totalAmount: 90000,
                  seats: [{ label: 'A1' }],
                  showtime: {
                    startsAt: '2027-01-01T12:00:00.000Z',
                    movie: { slug: 'm1', title: 'Phim Sắp Chiếu' },
                    hall: { name: 'Phòng 1', cinema: { name: 'Rạp A' } },
                  },
                },
              ],
              nextCursor: null,
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('scope=past')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                {
                  id: 'b2',
                  status: 'CONFIRMED',
                  totalAmount: 90000,
                  reviewable: true,
                  alreadyReviewed: false,
                  seats: [{ label: 'B1' }],
                  showtime: {
                    startsAt: '2026-01-01T12:00:00.000Z',
                    movie: { slug: 'm2', title: 'Phim Đã Xem 1' },
                    hall: { name: 'Phòng 1', cinema: { name: 'Rạp A' } },
                  },
                },
                {
                  id: 'b3',
                  status: 'CONFIRMED',
                  totalAmount: 90000,
                  reviewable: false,
                  alreadyReviewed: true,
                  seats: [{ label: 'B2' }],
                  showtime: {
                    startsAt: '2026-01-01T10:00:00.000Z',
                    movie: { slug: 'm3', title: 'Phim Đã Xem 2' },
                    hall: { name: 'Phòng 1', cinema: { name: 'Rạp A' } },
                  },
                },
              ],
              nextCursor: null,
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    globalThis.fetch = fetchMock;
    renderTickets();

    await waitFor(() => {
      expect(screen.getByText('Phim Sắp Chiếu')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Đánh giá' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Đã xem' }));
    await waitFor(() => {
      expect(screen.getByText('Phim Đã Xem 1')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Đánh giá' })).toBeInTheDocument();
    expect(screen.getByText('Đã đánh giá')).toBeInTheDocument();
  });

  it('shows EmptyState with link to /movies when there are no tickets', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
    );

    renderTickets();

    await waitFor(() => {
      expect(screen.getByText('Bạn chưa có vé sắp tới')).toBeInTheDocument();
    });
    const link = screen.getByRole('link', { name: 'Khám phá phim' });
    expect(link).toHaveAttribute('href', '/movies');
  });
});
