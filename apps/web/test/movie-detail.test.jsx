import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShowtimeButton } from '../src/components/ShowtimeButton.jsx';
import { AuthProvider } from '../src/lib/auth.jsx';
import { CityProvider } from '../src/lib/city.jsx';
import { MovieDetailPage } from '../src/pages/MovieDetailPage.jsx';

describe('MovieDetailPage & ShowtimeButton (C08)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('ShowtimeButton disables non-bookable slots and displays fill labels', () => {
    render(
      <MemoryRouter>
        <div>
          <ShowtimeButton
            slot={{
              showtimeId: 's1',
              startsAt: '2026-12-20T12:00:00.000Z',
              basePrice: 90000,
              availableSeats: 5,
              totalSeats: 100,
              bookable: true,
            }}
          />
          <ShowtimeButton
            slot={{
              showtimeId: 's2',
              startsAt: '2026-12-20T10:00:00.000Z',
              basePrice: 90000,
              availableSeats: 10,
              totalSeats: 100,
              bookable: false,
            }}
          />
        </div>
      </MemoryRouter>
    );

    expect(screen.getAllByText('Sắp hết').length).toBeGreaterThan(0);
    const disabledBtn = screen.getByRole('button', { name: /17:00/ });
    expect(disabledBtn).toBeDisabled();
  });

  it('hides unsafe non-YouTube trailer URLs, switches date, and shows Write Review only when eligible', async () => {
    let firstDate;
    const fetchMock = vi.fn((url) => {
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          new Response(
            JSON.stringify({ accessToken: 'tok', user: { id: 'u1', name: 'An', email: 'a@b.com' } }),
            { status: 200 }
          )
        );
      }
      if (url === '/api/movies/phim-test') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              movie: {
                id: 'm1',
                slug: 'phim-test',
                title: 'Phim Test',
                synopsis: 'Nội dung',
                durationMin: 110,
                genres: ['Hành động'],
                ageRating: 'T13',
                director: 'Đạo diễn A',
                cast: ['Diễn viên B'],
                posterUrl: '/p.svg',
                backdropUrl: '/b.svg',
                trailerUrl: 'https://evil.example.com/embed/xss',
                ratingAvg: 4.5,
                ratingCount: 2,
              },
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('/api/movies/phim-test/showtimes')) {
        const date = new URLSearchParams(url.split('?')[1]).get('date');
        firstDate ??= date;
        const showtimes = date === firstDate ? [] : [{
          cinema: { id: 'c1', name: 'Rạp có suất', address: 'Địa chỉ rạp' },
          groups: [],
        }];
        return Promise.resolve(new Response(JSON.stringify({ showtimes }), { status: 200 }));
      }
      if (url === '/api/movies/phim-test/reviews/eligibility') {
        return Promise.resolve(new Response(JSON.stringify({ eligible: true }), { status: 200 }));
      }
      if (url.includes('/api/movies/phim-test/reviews')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ items: [], nextCursor: null, summary: { avg: 4.5, count: 2, distribution: {} } }),
            { status: 200 }
          )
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
        <CityProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/movies/phim-test']}>
              <Routes>
                <Route path="/movies/:slug" element={<MovieDetailPage />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </CityProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Phim Test')).toBeInTheDocument();
    });

    // Unsafe trailer URL -> button not rendered
    expect(screen.queryByRole('button', { name: 'Xem trailer' })).not.toBeInTheDocument();

    // Eligible user sees "Viết đánh giá"
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Viết đánh giá' })).toBeInTheDocument();
    });

    const nextDate = await screen.findByRole('button', { name: /Xem suất ngày/ });
    expect(screen.queryByText('Rạp có suất')).not.toBeInTheDocument();
    fireEvent.click(nextDate);
    expect(await screen.findByText('Rạp có suất')).toBeInTheDocument();
  });
});
