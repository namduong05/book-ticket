import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { CityProvider } from './lib/city.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { CheckoutPage } from './pages/CheckoutPage.jsx';
import { CinemaDetailPage } from './pages/CinemaDetailPage.jsx';
import { CinemasPage } from './pages/CinemasPage.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { MovieDetailPage } from './pages/MovieDetailPage.jsx';
import { MoviesPage } from './pages/MoviesPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ShowtimePage } from './pages/ShowtimePage.jsx';
import { TicketDetailPage } from './pages/TicketDetailPage.jsx';
import { TicketsPage } from './pages/TicketsPage.jsx';
import { UiShowcasePage } from './pages/UiShowcasePage.jsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Placeholder({ title }) {
  return (
    <div className="rounded-[16px] border border-[#262C3F] bg-[#131722] p-6 text-sm text-[#9AA3B8]">
      {title}
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CityProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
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
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute>
                      <AdminPage />
                    </ProtectedRoute>
                  }
                />
                {import.meta.env.DEV && <Route path="/__ui" element={<UiShowcasePage />} />}
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </CityProvider>
    </QueryClientProvider>
  );
}
