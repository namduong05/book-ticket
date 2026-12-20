import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeatMap } from '../src/components/SeatMap.jsx';
import { AuthProvider } from '../src/lib/auth.jsx';
import { ShowtimePage } from '../src/features/booking/ShowtimePage.jsx';

describe('SeatMap & ShowtimePage realtime updates (C10)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders STANDARD, VIP, COUPLE, HELD, and SOLD seats and disables HELD/SOLD buttons', () => {
    const onToggle = vi.fn();
    const seats = [
      { id: 's1', label: 'A1', row: 'A', number: 1, type: 'STANDARD', price: 90000, status: 'AVAILABLE' },
      { id: 's2', label: 'A2', row: 'A', number: 2, type: 'VIP', price: 120000, status: 'AVAILABLE' },
      { id: 's3', label: 'A3', row: 'A', number: 3, type: 'COUPLE', price: 180000, status: 'AVAILABLE' },
      { id: 's4', label: 'A4', row: 'A', number: 4, type: 'STANDARD', price: 90000, status: 'HELD' },
      { id: 's5', label: 'A5', row: 'A', number: 5, type: 'STANDARD', price: 90000, status: 'SOLD' },
    ];

    render(<SeatMap seats={seats} selectedIds={[]} onToggleSeat={onToggle} />);

    const a1 = screen.getByRole('button', { name: /Ghế A1/ });
    const a2 = screen.getByRole('button', { name: /Ghế A2/ });
    const a3 = screen.getByRole('button', { name: /Ghế A3 \(Đôi\)/ });
    const a4 = screen.getByRole('button', { name: /Ghế A4/ });
    const a5 = screen.getByRole('button', { name: /Ghế A5/ });

    expect(a1).not.toBeDisabled();
    expect(a2).toHaveAttribute('data-type', 'VIP');
    expect(a3).toHaveAttribute('data-type', 'COUPLE');
    expect(a4).toBeDisabled();
    expect(a5).toBeDisabled();

    fireEvent.click(a4);
    fireEvent.click(a5);
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(a1);
    expect(onToggle).toHaveBeenCalledWith('s1');
  });

  it('updates seat status on seats:update socket event, sums price, and blocks selecting more than 8 seats', async () => {
    const seats = Array.from({ length: 10 }, (_, idx) => ({
      id: `s${idx + 1}`,
      label: `A${idx + 1}`,
      row: 'A',
      number: idx + 1,
      type: idx === 0 ? 'VIP' : 'STANDARD',
      price: idx === 0 ? 120000 : 90000,
      status: 'AVAILABLE',
    }));

    globalThis.fetch = vi.fn((url) => {
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 })
        );
      }
      if (url === '/api/showtimes/st1') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              showtime: {
                id: 'st1',
                startsAt: '2026-12-31T13:00:00.000Z',
                audio: 'Phụ đề Việt',
                movie: { title: 'Phim Test', ageRating: 'T13' },
                hall: { name: 'Phòng 1', format: 'IMAX', cinema: { name: 'Rạp A' } },
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url === '/api/showtimes/st1/seats') {
        return Promise.resolve(new Response(JSON.stringify({ seats }), { status: 200 }));
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    const handlers = {};
    const mockSocket = {
      emit: vi.fn(),
      on: vi.fn((evt, cb) => {
        handlers[evt] = cb;
      }),
      off: vi.fn(),
      disconnect: vi.fn(),
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/showtimes/st1']}>
            <Routes>
              <Route
                path="/showtimes/:id"
                element={<ShowtimePage createSocket={() => mockSocket} />}
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Ghế A1 / })).toBeInTheDocument();
    });

    // Select 8 seats (1 VIP 120k + 7 STANDARD 90k = 750,000)
    for (let i = 1; i <= 8; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`Ghế A${i} `) }));
    }
    expect(screen.getByText(/750\.000/)).toBeInTheDocument();

    // 9th seat should be blocked
    fireEvent.click(screen.getByRole('button', { name: /Ghế A9 / }));
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 8 ghế');

    // Emit seats:update from mock socket -> A10 becomes HELD and disabled
    act(() => {
      handlers['seats:update']({
        showtimeId: 'st1',
        seatIds: ['s10'],
        status: 'HELD',
      });
    });

    expect(screen.getByRole('button', { name: /Ghế A10 / })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Ghế A10 / })).toHaveAttribute('data-status', 'HELD');
  });
});
