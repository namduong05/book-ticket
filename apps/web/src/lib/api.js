let accessToken = null;
let refreshPromise = null;

/**
 * Custom error class for API responses.
 */
export class ApiError extends Error {
  /**
   * @param {string} code
   * @param {number} status
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(code, status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const data = await res.json();
      accessToken = data.accessToken ?? null;
      return data;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * Fetch wrapper with in-memory Bearer token and single-retry 401 refresh.
 * @param {string} path
 * @param {RequestInit & { _retried?: boolean }} [options]
 */
export async function apiFetch(path, options = {}) {
  const { _retried = false, headers: customHeaders, ...rest } = options;

  const headers = new Headers(customHeaders);
  if (rest.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
    credentials: 'include',
  });

  const skipRefresh =
    path === '/api/auth/refresh' || path === '/api/auth/login' || path === '/api/auth/register';

  if (res.status === 401 && !_retried && !skipRefresh) {
    const session = await refreshSession();
    if (session?.accessToken) {
      return apiFetch(path, { ...options, _retried: true });
    }
  }

  if (res.status === 204) {
    return null;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(
      data?.error?.code || 'UNKNOWN_ERROR',
      res.status,
      data?.error?.message || `Request failed with status ${res.status}`,
      data?.error?.details
    );
  }

  return data;
}
