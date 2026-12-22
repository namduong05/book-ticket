import { Router } from 'express';

const movieSlug = { name: 'slug', in: 'path', required: true, schema: { type: 'string' } };

const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'BookTickets API',
    version: '0.1.0',
    description: 'Concurrency-safe ticket booking API (Redis Lua hold + Postgres partial unique index).',
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  paths: {
    '/api/admin/movies/{id}': {
      delete: {
        summary: 'Delete a movie without upcoming screenings or booking history',
        description: 'Requires the ADMIN role.',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: {
          204: { description: 'Movie deleted' },
          400: { description: 'Invalid movie ID' },
          401: { description: 'Missing or invalid access token' },
          403: { description: 'Admin role required' },
          404: { description: 'NOT_FOUND — Movie does not exist' },
          409: { description: 'MOVIE_HAS_SHOWTIMES or MOVIE_HAS_BOOKINGS' },
        },
      },
    },
    '/health': {
      get: { summary: 'Health check (Postgres + Redis)', responses: { 200: { description: 'OK' }, 503: { description: 'Degraded' } } },
    },
    '/api/auth/register': {
      post: { summary: 'Register a new user', responses: { 201: { description: 'Created' } } },
    },
    '/api/auth/login': {
      post: { summary: 'Login and receive access token + refresh cookie', responses: { 200: { description: 'OK' } } },
    },
    '/api/auth/refresh': {
      post: { summary: 'Rotate refresh token', responses: { 200: { description: 'OK' } } },
    },
    '/api/auth/logout': {
      post: { summary: 'Revoke refresh token', responses: { 204: { description: 'No Content' } } },
    },
    '/api/auth/me': {
      get: { summary: 'Get current user profile', responses: { 200: { description: 'OK' } } },
    },
    '/api/movies': {
      get: {
        summary: 'Browse the movie catalog',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['now_showing', 'coming_soon'] } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['popular', 'rating', 'newest'] } },
          ...['city', 'genre', 'q', 'cursor'].map((name) => ({
            name, in: 'query', schema: { type: 'string' },
          })),
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
        ],
        responses: { 200: { description: 'Movie page and next cursor' } },
      },
    },
    '/api/movies/featured': {
      get: { summary: 'List featured movies', responses: { 200: { description: 'Featured movies' } } },
    },
    '/api/movies/trending': {
      get: { summary: 'List trending movies', responses: { 200: { description: 'Trending movies' } } },
    },
    '/api/movies/{slug}': {
      parameters: [movieSlug],
      get: { summary: 'Get movie details', responses: { 200: { description: 'Movie details' }, 404: { description: 'Movie not found' } } },
    },
    '/api/movies/{slug}/showtimes': {
      parameters: [movieSlug],
      get: {
        summary: 'List showtimes by cinema',
        parameters: [
          { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'city', in: 'query', schema: { type: 'string' } },
        ],
        responses: { 200: { description: 'Showtimes for the selected local date' }, 404: { description: 'Movie not found' } },
      },
    },
    '/api/movies/{slug}/reviews': {
      parameters: [movieSlug],
      get: { summary: 'List public movie reviews and rating summary', responses: { 200: { description: 'Review page' } } },
      post: {
        summary: 'Review a completed screening',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: {
            type: 'object',
            required: ['rating', 'content'],
            properties: {
              rating: { type: 'integer', minimum: 1, maximum: 5 },
              title: { type: 'string' },
              content: { type: 'string' },
            },
          } } },
        },
        responses: {
          201: { description: 'Review created' },
          403: { description: 'No eligible booking' },
          409: { description: 'Movie already reviewed' },
        },
      },
    },
    '/api/movies/{slug}/reviews/eligibility': {
      parameters: [movieSlug],
      get: {
        summary: 'Check whether the signed-in viewer can review a movie',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Review eligibility' }, 401: { description: 'Authentication required' } },
      },
    },
    '/api/showtimes/{id}': {
      get: { summary: 'Get showtime detail', responses: { 200: { description: 'OK' }, 404: { description: 'Not Found' } } },
    },
    '/api/showtimes/{id}/seats': {
      get: { summary: 'Get showtime seat map with live statuses', responses: { 200: { description: 'OK' } } },
    },
    '/api/bookings': {
      get: { summary: 'List my bookings by upcoming or past showtimes (cursor pagination)', responses: { 200: { description: 'OK' } } },
      post: { summary: 'Create a PENDING booking and hold seats', responses: { 201: { description: 'Created' }, 409: { description: 'Seat Unavailable' } } },
    },
    '/api/bookings/{id}': {
      get: { summary: 'Get booking detail', responses: { 200: { description: 'OK' } } },
    },
    '/api/bookings/{id}/pay': {
      post: { summary: 'Idempotent payment with Idempotency-Key header', responses: { 200: { description: 'Confirmed' }, 402: { description: 'Payment Failed' }, 410: { description: 'Expired' } } },
    },
    '/api/bookings/{id}/cancel': {
      post: { summary: 'Cancel a PENDING booking', responses: { 200: { description: 'Cancelled' } } },
    },
  },
};

/**
 * Create router serving OpenAPI spec and Swagger UI at /docs.
 * @returns {import('express').Router}
 */
export function createDocsRouter() {
  const router = Router();

  router.get('/openapi.json', (_req, res) => {
    res.status(200).json(openApiSpec);
  });

  router.get('/', (_req, res) => {
    res.status(200).type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BookTickets API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.ui = SwaggerUIBundle({ url: '/docs/openapi.json', dom_id: '#swagger-ui' });
  </script>
</body>
</html>`);
  });

  return router;
}
