import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CityProvider } from '../src/lib/city.jsx';
import { MoviesPage } from '../src/pages/MoviesPage.jsx';

describe('MoviesPage (C07)', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function renderMovies(initialUrl = '/movies') {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <CityProvider>
          <MemoryRouter initialEntries={[initialUrl]}>
            <Routes>
              <Route path="/movies" element={<MoviesPage />} />
            </Routes>
          </MemoryRouter>
        </CityProvider>
      </QueryClientProvider>
    );
  }

  it('switches tabs/filters, calls API with matching params, and appends Load More without duplicates', async () => {
    const fetchMock = vi.fn((url) => {
      if (url.includes('status=coming_soon') && url.includes('cursor=c1')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                { id: 'm1', slug: 'm1', title: 'Phim 1', durationMin: 100, ageRating: 'P', posterUrl: '/1.svg' },
                { id: 'm2', slug: 'm2', title: 'Phim 2', durationMin: 110, ageRating: 'K', posterUrl: '/2.svg' },
              ],
              nextCursor: null,
            }),
            { status: 200 }
          )
        );
      }
      if (url.includes('status=coming_soon')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              items: [
                { id: 'm1', slug: 'm1', title: 'Phim 1', durationMin: 100, ageRating: 'P', posterUrl: '/1.svg' },
              ],
              nextCursor: 'c1',
            }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
      );
    });

    globalThis.fetch = fetchMock;
    renderMovies('/movies');

    await waitFor(() => {
      expect(screen.getByText('Không tìm thấy phim phù hợp')).toBeInTheDocument();
    });

    // Switch to "Sắp chiếu" tab
    fireEvent.click(screen.getByRole('tab', { name: 'Sắp chiếu' }));

    await waitFor(() => {
      expect(screen.getByText('Phim 1')).toBeInTheDocument();
    });
    expect(fetchMock.mock.calls.some((c) => c[0].includes('status=coming_soon'))).toBe(true);

    // Click "Tải thêm" -> appends Phim 2 without duplicating Phim 1
    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm' }));
    await waitFor(() => {
      expect(screen.getByText('Phim 2')).toBeInTheDocument();
    });
    expect(screen.getAllByText('Phim 1')).toHaveLength(1);
  });

  it('debounces a keyword and clears an in-flight search back to the catalog', async () => {
    const movie = { id: 'm1', slug: 'm1', title: 'Phim trong danh mục', durationMin: 100, ageRating: 'P', posterUrl: '/1.svg' };
    let searchSignal;
    const fetchMock = vi.fn((url, options) => {
      if (new URL(url, 'http://localhost').searchParams.has('q')) {
        searchSignal = options.signal;
        return new Promise((_, reject) => {
          searchSignal.addEventListener('abort', () => reject(searchSignal.reason), { once: true });
        });
      }
      return Promise.resolve(Response.json({ items: [movie], nextCursor: null }));
    });
    globalThis.fetch = fetchMock;
    renderMovies();
    expect(await screen.findByText(movie.title)).toBeInTheDocument();

    const input = screen.getByRole('searchbox', { name: 'Tìm kiếm phim' });
    fireEvent.change(input, { target: { value: 'phi' } });
    fireEvent.change(input, { target: { value: 'phim hay' } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Đang tải')).toBeInTheDocument();

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[1][0]).toContain('q=phim+hay');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));

    expect(input).toHaveValue('');
    expect(await screen.findByText(movie.title)).toBeInTheDocument();
    expect(searchSignal.aborted).toBe(true);
  });

  it('restores filter state from URL query params', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200 })
    );
    globalThis.fetch = fetchMock;

    renderMovies('/movies?status=coming_soon&sort=rating&q=than');

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });

    const calledUrl = fetchMock.mock.calls[0][0];
    expect(calledUrl).toContain('status=coming_soon');
    expect(calledUrl).toContain('sort=rating');
    expect(calledUrl).toContain('q=than');
    expect(screen.getByLabelText('Tìm kiếm phim').value).toBe('than');
    expect(screen.getByLabelText('Sắp xếp').value).toBe('rating');
  });
});
