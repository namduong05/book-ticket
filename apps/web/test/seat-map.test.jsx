import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeatMap } from '../src/components/SeatMap.jsx';
import { AuthProvider } from '../src/lib/auth.jsx';
import { EventDetailPage } from '../src/pages/EventDetailPage.jsx';

describe('SeatMap & realtime updates', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders AVAILABLE, HELD, and SOLD seats and disables HELD/SOLD buttons', () => {
    const onToggle = vi.fn();
    const seats = [
      { id: 's1', label: 'A1', row: 'A', number: 1, price: 500000, status: 'AVAILABLE' },
      { id: 's2', label: 'A2', row: 'A', number: 2, price: 500000, status: 'HELD' },
      { id: 's3', label: 'A3', row: 'A', number: 3, price: 500000, status: 'SOLD' },
    ];

    render(<SeatMap seats={seats} selectedIds={[]} onToggleSeat={onToggle} />);

    const a1 = screen.getByRole('button', { name: 'A1' });
    const a2 = screen.getByRole('button', { name: 'A2' });
    const a3 = screen.getByRole('button', { name: 'A3' });

    expect(a1).not.toBeDisabled();
    expect(a2).toBeDisabled();
    expect(a3).toBeDisabled();

    fireEvent.click(a2);
    fireEvent.click(a3);
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(a1);
    expect(onToggle).toHaveBeenCalledWith('s1');
  });

  it('updates seat status on seats:update socket event and blocks selecting more than 6 seats', async () => {
    const seats = Array.from({ length: 8 }, (_, idx) => ({
      id: `s${idx + 1}`,
      label: `A${idx + 1}`,
      row: 'A',
      number: idx + 1,
      price: 500000,
      status: 'AVAILABLE',
    }));

    globalThis.fetch = vi.fn((url) => {
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED' } }), { status: 401 })
        );
      }
      if (url === '/api/events/e1') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              event: {
                id: 'e1',
                name: 'Concert Demo',
                venue: 'Arena',
                startsAt: '2026-12-31T13:00:00.000Z',
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url === '/api/events/e1/seats') {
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
          <MemoryRouter initialEntries={['/events/e1']}>
            <Routes>
              <Route
                path="/events/:id"
                element={<EventDetailPage createSocket={() => mockSocket} />}
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'A1' })).toBeInTheDocument();
    });

    // Select 6 seats
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: `A${i}` }));
    }
    // 7th seat should be blocked
    fireEvent.click(screen.getByRole('button', { name: 'A7' }));
    expect(screen.getByRole('alert')).toHaveTextContent('tối đa 6 ghế');

    // Emit seats:update from mock socket -> A8 becomes HELD and disabled
    act(() => {
      handlers['seats:update']({
        eventId: 'e1',
        seatIds: ['s8'],
        status: 'HELD',
      });
    });

    expect(screen.getByRole('button', { name: 'A8' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'A8' })).toHaveAttribute('data-status', 'HELD');
  });
});
