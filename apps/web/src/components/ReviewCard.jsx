import { Link } from 'react-router-dom';
import { Avatar, RatingStars } from './ui/index.js';

export function ReviewCard({ review }) {
  return (
    <article className="flex flex-col justify-between rounded-[16px] border border-outline bg-panel p-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Avatar name={review.authorName} />
            <div>
              <p className="text-sm font-semibold text-ink">{review.authorName}</p>
              {review.watchedAt?.cinemaName && (
                <p className="text-xs text-positive">Đã xem tại {review.watchedAt.cinemaName}</p>
              )}
            </div>
          </div>
          <RatingStars value={review.rating} readOnly size="sm" />
        </div>
        {review.title && <h3 className="text-sm font-semibold text-ink">{review.title}</h3>}
        <p className="line-clamp-3 text-sm text-subtle">{review.content}</p>
      </div>
      {review.movie && (
        <Link
          to={`/movies/${review.movie.slug}`}
          className="mt-3 text-xs font-medium text-gold-ink hover:underline"
        >
          {review.movie.title} →
        </Link>
      )}
    </article>
  );
}
