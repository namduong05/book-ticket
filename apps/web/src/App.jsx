import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { CityProvider } from './lib/city.jsx';

const AdminPage = lazy(() =>
  import('./pages/AdminPage.jsx').then((module) => ({ default: module.AdminPage }))
);
const CheckoutPage = lazy(() =>
  import('./features/booking/CheckoutPage.jsx').then((module) => ({ default: module.CheckoutPage }))
);
const CinemaDetailPage = lazy(() =>
  import('./pages/CinemaDetailPage.jsx').then((module) => ({ default: module.CinemaDetailPage }))
);
const CinemasPage = lazy(() =>
  import('./pages/CinemasPage.jsx').then((module) => ({ default: module.CinemasPage }))
);
const HomePage = lazy(() =>
  import('./pages/HomePage.jsx').then((module) => ({ default: module.HomePage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage.jsx').then((module) => ({ default: module.LoginPage }))
);
const MovieDetailPage = lazy(() =>
  import('./pages/MovieDetailPage.jsx').then((module) => ({ default: module.MovieDetailPage }))
);
const MoviesPage = lazy(() =>
  import('./pages/MoviesPage.jsx').then((module) => ({ default: module.MoviesPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage.jsx').then((module) => ({ default: module.NotFoundPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/RegisterPage.jsx').then((module) => ({ default: module.RegisterPage }))
);
const ShowtimePage = lazy(() =>
  import('./features/booking/ShowtimePage.jsx').then((module) => ({ default: module.ShowtimePage }))
);
const TicketDetailPage = lazy(() =>
  import('./features/booking/TicketDetailPage.jsx').then((module) => ({
    default: module.TicketDetailPage,
  }))
);
const TicketsPage = lazy(() =>
  import('./features/booking/TicketsPage.jsx').then((module) => ({ default: module.TicketsPage }))
);
const UiShowcasePage = lazy(() =>
  import('./pages/UiShowcasePage.jsx').then((module) => ({ default: module.UiShowcasePage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CityProvider>
        <AuthProvider>
          <BrowserRouter>
            <Suspense
              fallback={
                <p role="status" className="p-6">
                  Đang tải trang…
                </p>
              }
            >
              <Routes>
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute role="ADMIN">
                      <AdminPage />
                    </ProtectedRoute>
                  }
                />
                <Route element={<Layout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/movies" element={<MoviesPage />} />
                  <Route path="/movies/:slug" element={<MovieDetailPage />} />
                  <Route path="/cinemas" element={<CinemasPage />} />
                  <Route path="/cinemas/:slug" element={<CinemaDetailPage />} />
                  <Route path="/showtimes/:id" element={<ShowtimePage />} />
                  <Route
                    path="/checkout/:bookingId"
                    element={
                      <ProtectedRoute>
                        <CheckoutPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tickets"
                    element={
                      <ProtectedRoute>
                        <TicketsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/tickets/:bookingId"
                    element={
                      <ProtectedRoute>
                        <TicketDetailPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  {import.meta.env.DEV && <Route path="/__ui" element={<UiShowcasePage />} />}
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </AuthProvider>
      </CityProvider>
    </QueryClientProvider>
  );
}
