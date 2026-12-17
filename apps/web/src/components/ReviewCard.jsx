import { Link } from 'react-router-dom';
import { Avatar, RatingStars } from './ui/index.js';

export function ReviewCard({ review }) {
  return (
    <article className="flex flex-col justify-between rounded-[16px] border border-[#262C3F] bg-[#131722] p-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Avatar name={review.authorName} />
            <div>
              <p className="text-sm font-semibold text-[#F3F4F8]">{review.authorName}</p>
              {review.watchedAt?.cinemaName && (
                <p className="text-xs text-[#30A46C]">Đã xem tại {review.watchedAt.cinemaName}</p>
              )}
            </div>
          </div>
          <RatingStars value={review.rating} readOnly size="sm" />
        </div>
        {review.title && <h3 className="text-sm font-semibold text-[#F3F4F8]">{review.title}</h3>}
        <p className="line-clamp-3 text-sm text-[#9AA3B8]">{review.content}</p>
      </div>
      {review.movie && (
        <Link
          to={`/movies/${review.movie.slug}`}
          className="mt-3 text-xs font-medium text-[#F5B301] hover:underline"
        >
          {review.movie.title} →
        </Link>
      )}
    </article>
  );
}
