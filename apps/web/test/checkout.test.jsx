import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCountdown } from '../src/features/booking/useCountdown.js';
import { CheckoutPage } from '../src/features/booking/CheckoutPage.jsx';

describe('Checkout & useCountdown', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('useCountdown counts down accurately and stops at 0', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-08T12:00:00.000Z').getTime();
    vi.setSystemTime(now);
    const expiresAt = new Date(now + 3000).toISOString();

    const { result } = renderHook(() => useCountdown(expiresAt));
    expect(result.current).toBe(3);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current).toBe(2);

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(result.current).toBe(0);
  });

  it('reuses the exact same Idempotency-Key when retrying after a network error', async () => {
    const futureExpiry = new Date(Date.now() + 60_000).toISOString();
    const fetchMock = vi.fn((url) => {
      if (url === '/api/bookings/b1') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              booking: {
                id: 'b1',
                status: 'PENDING',
                totalAmount: 500000,
                expiresAt: futureExpiry,
                event: { id: 'e1', name: 'Concert Demo' },
                seats: [{ id: 's1', label: 'A1' }],
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url === '/api/bookings/b1/pay') {
        if (fetchMock.mock.calls.filter((c) => c[0] === '/api/bookings/b1/pay').length === 1) {
          return Promise.reject(new Error('Network error'));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ booking: { id: 'b1', status: 'CONFIRMED' } }), {
            status: 200,
          })
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    globalThis.fetch = fetchMock;

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/checkout/b1']}>
          <Routes>
            <Route path="/checkout/:bookingId" element={<CheckoutPage />} />
            <Route path="/bookings" element={<div>My Bookings</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Thanh toán' })).toBeInTheDocument();
    });

    // First attempt -> network error
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network error');
    });

    // Second attempt -> succeeds and must reuse the same Idempotency-Key
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán' }));
    await waitFor(() => {
      expect(screen.getByText('Đặt vé thành công!')).toBeInTheDocument();
    });

    const payCalls = fetchMock.mock.calls.filter((c) => c[0] === '/api/bookings/b1/pay');
    expect(payCalls).toHaveLength(2);
    const key1 = payCalls[0][1].headers.get('Idempotency-Key');
    const key2 = payCalls[1][1].headers.get('Idempotency-Key');
    expect(key1).toBeTruthy();
    expect(key1).toBe(key2);
  });

  it('hides/disables payment button when booking is expired', async () => {
    const pastExpiry = new Date(Date.now() - 5000).toISOString();
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          booking: {
            id: 'b1',
            status: 'PENDING',
            totalAmount: 500000,
            expiresAt: pastExpiry,
            event: { id: 'e1', name: 'Concert Demo' },
            seats: [{ id: 's1', label: 'A1' }],
          },
        }),
        { status: 200 }
      )
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/checkout/b1']}>
          <Routes>
            <Route path="/checkout/:bookingId" element={<CheckoutPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Hết hạn')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Thanh toán' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quay lại chọn ghế' })).toBeInTheDocument();
  });
});
