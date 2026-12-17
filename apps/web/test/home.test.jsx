import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HeroCarousel } from '../src/components/HeroCarousel.jsx';
import { RankedList } from '../src/components/RankedList.jsx';
import { CityProvider } from '../src/lib/city.jsx';
import { HomePage } from '../src/pages/HomePage.jsx';

describe('HomePage & components (C06)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders sections and isolates API error to only the failing section with retry button', async () => {
    globalThis.fetch = vi.fn((url) => {
      if (url.includes('/api/movies/featured')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              movies: [
                {
                  id: 'f1',
                  slug: 'phim-1',
                  title: 'Phim Nổi Bật 1',
                  synopsis: 'Mô tả',
                  durationMin: 120,
                  ageRating: 'T13',
                  backdropUrl: '/seed/a.svg',
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('/api/movies/trending')) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: 'Lỗi trending' } }), { status: 500 })
        );
      }
      if (url.includes('/api/movies')) {
        return Promise.resolve(JSON.stringify({ items: [] }) && new Response(JSON.stringify({ items: [] }), { status: 200 }));
      }
      if (url.includes('/api/cinemas')) {
        return Promise.resolve(new Response(JSON.stringify({ cinemas: [] }), { status: 200 }));
      }
      if (url.includes('/api/reviews/featured')) {
        return Promise.resolve(new Response(JSON.stringify({ reviews: [] }), { status: 200 }));
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <CityProvider>
          <MemoryRouter>
            <HomePage />
          </MemoryRouter>
        </CityProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Phim Nổi Bật 1')).toBeInTheDocument();
    });

    // Trending failed -> shows ErrorState with "Thử lại", while other sections still render
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Lỗi trending');
    });
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.getByText('Đang chiếu')).toBeInTheDocument();
  });

  it('RankedList numbers items 1..N in order', () => {
    const movies = [
      { id: '1', slug: 'm1', title: 'Top 1', durationMin: 100, ageRating: 'P', posterUrl: '/a.svg', ratingAvg: 4.5 },
      { id: '2', slug: 'm2', title: 'Top 2', durationMin: 110, ageRating: 'T13', posterUrl: '/b.svg', ratingAvg: 4.2 },
    ];
    render(
      <MemoryRouter>
        <RankedList movies={movies} />
      </MemoryRouter>
    );

    expect(screen.getByLabelText('Hạng 1')).toHaveTextContent('1');
    expect(screen.getByLabelText('Hạng 2')).toHaveTextContent('2');
  });

  it('HeroCarousel pauses on hover and supports keyboard ArrowRight/ArrowLeft', () => {
    vi.useFakeTimers();
    const movies = [
      { id: '1', slug: 'm1', title: 'Slide Một', synopsis: 'S1', durationMin: 100, ageRating: 'P', backdropUrl: '/1.svg' },
      { id: '2', slug: 'm2', title: 'Slide Hai', synopsis: 'S2', durationMin: 110, ageRating: 'T13', backdropUrl: '/2.svg' },
    ];

    render(
      <MemoryRouter>
        <HeroCarousel movies={movies} />
      </MemoryRouter>
    );

    const carousel = screen.getByRole('region', { name: 'Phim nổi bật' });
    expect(screen.getByText('Slide Một')).toBeInTheDocument();

    // Hover pauses auto-advance
    fireEvent.mouseEnter(carousel);
    act(() => {
      vi.advanceTimersByTime(6500);
    });
    expect(screen.getByText('Slide Một')).toBeInTheDocument();

    // Keyboard ArrowRight advances to Slide Hai
    fireEvent.keyDown(carousel, { key: 'ArrowRight' });
    expect(screen.getByText('Slide Hai')).toBeInTheDocument();

    // Keyboard ArrowLeft goes back to Slide Một
    fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
    expect(screen.getByText('Slide Một')).toBeInTheDocument();
  });
});
