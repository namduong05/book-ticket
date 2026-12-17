import { Clock, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui/index.js';

export function MovieCard({ movie }) {
  return (
    <Link
      to={`/movies/${movie.slug}`}
      className="group block w-[160px] shrink-0 sm:w-[190px] focus-visible:outline-2 focus-visible:outline-[#F5B301] rounded-[16px]"
    >
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[16px] border border-[#262C3F] bg-[#131722]">
        <img
          src={movie.posterUrl}
          alt={movie.title}
          loading="lazy"
          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
        />
        <div className="absolute top-2 left-2">
          <Badge tone={movie.ageRating} />
        </div>
        {movie.ratingAvg > 0 && (
          <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md bg-[#0B0D12]/85 px-1.5 py-0.5 text-xs font-semibold text-[#F5B301]">
            <Star className="h-3 w-3 fill-[#F5B301]" aria-hidden="true" />
            <span>{movie.ratingAvg}</span>
          </div>
        )}
      </div>
      <h3 className="mt-2 truncate text-sm font-semibold text-[#F3F4F8] group-hover:text-[#F5B301]">
        {movie.title}
      </h3>
      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#9AA3B8]">
        <Clock className="h-3 w-3" aria-hidden="true" />
        <span>{movie.durationMin} phút</span>
      </p>
    </Link>
  );
}
