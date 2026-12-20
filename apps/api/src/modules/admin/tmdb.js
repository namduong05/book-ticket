import { AppError } from '../../lib/errors.js';

export async function fetchTmdbMovie(tmdbId) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) {
    throw new AppError('TMDB_NOT_CONFIGURED', 503, 'Máy chủ chưa cấu hình TMDB_READ_ACCESS_TOKEN');
  }

  async function getDetails(language) {
    const params = new URLSearchParams({ language, append_to_response: 'credits,videos' });
    try {
      const response = await globalThis.fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?${params}`, {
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

  const movie = await getDetails('vi-VN');
  const localTrailer = findTrailer(movie);
  const fallback = movie.overview?.trim() && localTrailer ? movie : await getDetails('en-US');
  const title = movie.title?.trim() || fallback.title?.trim();
  const synopsis = movie.overview?.trim() || fallback.overview?.trim();
  const posterUrl = imageUrl(movie.poster_path, 'w500') || imageUrl(fallback.poster_path, 'w500');
  const releaseDate = new Date(`${movie.release_date}T00:00:00.000Z`);
  if (!title || !synopsis || !posterUrl || !Number.isInteger(movie.runtime) || movie.runtime <= 0 ||
      Number.isNaN(releaseDate.getTime())) {
    throw new AppError('TMDB_INCOMPLETE_MOVIE', 422, 'Phim trên TMDB thiếu thông tin bắt buộc');
  }

  const trailer = localTrailer || findTrailer(fallback);
  return {
    title,
    originalTitle: movie.original_title || null,
    synopsis,
    durationMin: movie.runtime,
    genres: movie.genres.map(({ name }) => name),
    releaseDate,
    language: movie.original_language,
    director: movie.credits?.crew.find(({ job }) => job === 'Director')?.name || 'Chưa có thông tin',
    cast: movie.credits?.cast.slice(0, 8).map(({ name }) => name) || [],
    posterUrl,
    backdropUrl: imageUrl(movie.backdrop_path, 'w1280') || posterUrl,
    trailerUrl: trailer ? `https://www.youtube-nocookie.com/embed/${trailer.key}` : null,
  };
}

function findTrailer(movie) {
  return movie.videos?.results.find(({ site, type, key }) =>
    site === 'YouTube' && type === 'Trailer' && /^[\w-]{11}$/.test(key)
  );
}

function imageUrl(path, size) {
  return /^\/[\w.-]+$/.test(path) ? `https://image.tmdb.org/t/p/${size}${path}` : null;
}
