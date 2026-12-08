import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../src/components/ProtectedRoute.jsx';
import { apiFetch, setAccessToken } from '../src/lib/api.js';
import { AuthProvider } from '../src/lib/auth.jsx';

describe('Web Auth & API client', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated users from ProtectedRoute to /login', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'No token' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/bookings']}>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route
              path="/bookings"
              element={
                <ProtectedRoute>
                  <div>Secret Bookings</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });
    expect(screen.queryByText('Secret Bookings')).not.toBeInTheDocument();
  });

  it('refreshes access token on 401 and retries the original request exactly once', async () => {
    setAccessToken('expired-token');

    const fetchMock = vi
      .fn()
      // 1. Original request returns 401
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      // 2. Refresh endpoint returns new accessToken
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: 'fresh-token',
            user: { id: 'u1', email: 'a@b.com', name: 'A' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      // 3. Retried original request succeeds
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    globalThis.fetch = fetchMock;

    const data = await apiFetch('/api/bookings');
    expect(data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh');
  });

  it('does not retry more than once if retried request still returns 401', async () => {
    setAccessToken('expired-token');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accessToken: 'fresh-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Still 401' } }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    globalThis.fetch = fetchMock;

    await expect(apiFetch('/api/bookings')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
