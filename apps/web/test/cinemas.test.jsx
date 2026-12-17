import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CityProvider } from '../src/lib/city.jsx';
import { CinemaDetailPage } from '../src/pages/CinemaDetailPage.jsx';
import { CinemasPage } from '../src/pages/CinemasPage.jsx';

describe('CinemasPage & CinemaDetailPage (C09)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('filters cinemas by city chip', async () => {
    const fetchMock = vi.fn((url) => {
      if (url.includes('city=ha-noi')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              cinemas: [
                {
                  id: 'c1',
                  name: 'Starlight Hoàn Kiếm',
                  slug: 'starlight-hoan-kiem',
                  address: '24 Hàng Bài',
                  imageUrl: '/seed/a.svg',
                  formats: ['IMAX'],
                },
              ],
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            cinemas: [
              {
                id: 'c2',
                name: 'Lumière Quận 1',
                slug: 'lumiere-quan-1',
                address: '65 Lê Lợi',
                imageUrl: '/seed/b.svg',
                formats: ['TWO_D'],
              },
            ],
          }),
          { status: 200 }
        )
      );
    });

    globalThis.fetch = fetchMock;
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <CityProvider>
          <MemoryRouter>
            <CinemasPage />
          </MemoryRouter>
        </CityProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Lumière Quận 1')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hà Nội' }));
    await waitFor(() => {
      expect(screen.getByText('Starlight Hoàn Kiếm')).toBeInTheDocument();
    });
  });

  it('renders cinema halls, Google Maps link with coordinates, and EmptyState when no showtimes', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          cinema: {
            id: 'c1',
            name: 'Starlight Hoàn Kiếm',
            slug: 'starlight-hoan-kiem',
            address: '24 Hàng Bài, Hà Nội',
            phone: '024 3824 1001',
            description: 'Rạp trung tâm',
            amenities: ['Dolby Atmos'],
            openingHours: '08:30 - 23:30',
            imageUrl: '/seed/a.svg',
            latitude: 21.0245,
            longitude: 105.8522,
            halls: [{ id: 'h1', name: 'Phòng 1', format: 'IMAX', seatCount: 140 }],
          },
          movies: [],
        }),
        { status: 200 }
      )
    );

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/cinemas/starlight-hoan-kiem']}>
          <Routes>
            <Route path="/cinemas/:slug" element={<CinemaDetailPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Starlight Hoàn Kiếm')).toBeInTheDocument();
    });

    expect(screen.getByText('Phòng 1')).toBeInTheDocument();
    expect(screen.getByText('140 ghế')).toBeInTheDocument();

    const mapsLink = screen.getByRole('link', { name: /Mở Google Maps/ });
    expect(mapsLink).toHaveAttribute('href', 'https://www.google.com/maps?q=21.0245,105.8522');

    expect(screen.getByText('Chưa có suất chiếu trong ngày này')).toBeInTheDocument();
  });
});
