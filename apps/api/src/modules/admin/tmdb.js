import { AppError } from '../../lib/errors.js';

async function tmdbRequest(path, params) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new AppError('TMDB_NOT_CONFIGURED', 503, 'Máy chủ chưa cấu hình TMDB_READ_ACCESS_TOKEN');
  }

  try {
    const response = await globalThis.fetch(`https://api.themoviedb.org/3/${path}?${params}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: globalThis.AbortSignal.timeout(8000),
    });
    if (response.status === 404) {
      throw new AppError('TMDB_NOT_FOUND', 404, 'Không tìm thấy phim trên TMDB');
    }
    if (!response.ok) throw new Error('TMDB request failed');
    return await response.json();
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('TMDB_UNAVAILABLE', 502, 'Không thể lấy dữ liệu từ TMDB');
  }
}

export async function fetchPopularTmdbMovieIds(page) {
  const params = new URLSearchParams({ language: 'vi-VN', region: 'VN', page });
  const { results } = await tmdbRequest('movie/popular', params);
  return results.filter((movie) => !movie.adult).map(({ id }) => id);
}

export async function searchTmdbMovies(query) {
  const params = new URLSearchParams({ query, language: 'vi-VN', include_adult: 'false' });
  const { results } = await tmdbRequest('search/movie', params);
  return results.slice(0, 8).map((movie) => ({
    tmdbId: movie.id,
    title: movie.title,
    originalTitle: movie.original_title,
    releaseDate: movie.release_date,
    posterUrl: imageUrl(movie.poster_path, 'w92'),
  }));
}

export async function fetchTmdbMovie(tmdbId) {
  const getDetails = (language) =>
    tmdbRequest(
      `movie/${tmdbId}`,
      new URLSearchParams({
        language,
        append_to_response: 'credits,videos,release_dates',
      })
    );
  const movie = await getDetails('vi-VN');
  const localTrailer = findTrailer(movie);
  const fallback = movie.overview?.trim() && localTrailer ? movie : await getDetails('en-US');
  const title = movie.title?.trim() || fallback.title?.trim();
  const synopsis = movie.overview?.trim() || fallback.overview?.trim();
  const posterUrl = imageUrl(movie.poster_path, 'w500') || imageUrl(fallback.poster_path, 'w500');
  const releaseDate = new Date(`${movie.release_date}T00:00:00.000Z`);
  const trailer = localTrailer || findTrailer(fallback);
  return {
    ratingSuggestion: suggestRating(
      movie.release_dates?.results || fallback.release_dates?.results || []
    ),
    title: title || '',
    originalTitle: movie.original_title || null,
    synopsis: synopsis || '',
    durationMin: movie.runtime || fallback.runtime || null,
    genres: (movie.genres || []).map(({ name }) => name),
    releaseDate: Number.isNaN(releaseDate.getTime()) ? null : releaseDate,
    language: movie.original_language || 'und',
    director:
      movie.credits?.crew?.find(({ job }) => job === 'Director')?.name || 'Chưa có thông tin',
    cast: movie.credits?.cast?.slice(0, 8).map(({ name }) => name) || [],
    posterUrl,
    backdropUrl: imageUrl(movie.backdrop_path, 'w1280') || posterUrl,
    trailerUrl: trailer ? `https://www.youtube-nocookie.com/embed/${trailer.key}` : null,
  };
}

function findTrailer(movie) {
  return movie.videos?.results?.find(
    ({ site, type, key }) => site === 'YouTube' && type === 'Trailer' && /^[\w-]{11}$/.test(key)
  );
}

function imageUrl(path, size) {
  return /^\/[\w.-]+$/.test(path) ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}

const vnRatings = new Map([
  ['P', 'P'],
  ['K', 'K'],
  ['T13', 'T13'],
  ['T16', 'T16'],
  ['T18', 'T18'],
  ['C13', 'T13'],
  ['C16', 'T16'],
  ['C18', 'T18'],
  ['C', null],
]);
const usRatings = new Map([
  ['G', 'P'],
  ['PG', 'K'],
  ['PG-13', 'T13'],
  ['R', 'T16'],
  ['NC-17', 'T18'],
]);

function suggestRating(regions) {
  for (const [country, ratings] of [
    ['VN', vnRatings],
    ['US', usRatings],
  ]) {
    const releases = regions.find(({ iso_3166_1 }) => iso_3166_1 === country)?.release_dates || [];
    const candidates = [...releases.filter(({ type }) => type === 3 || type === 2), ...releases];
    for (const release of candidates) {
      const certification = release.certification?.trim().toUpperCase();
      if (ratings.has(certification)) {
        return { country, certification, ageRating: ratings.get(certification) };
      }
    }
  }
  return null;
}
