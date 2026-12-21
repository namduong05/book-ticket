import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui/index.js';

export function CinemaCard({ cinema }) {
  return (
    <Link
      to={`/cinemas/${cinema.slug}`}
      className="group block overflow-hidden rounded-[16px] border border-outline bg-panel transition hover:border-[#F5B301]/60"
    >
      <div className="aspect-video w-full overflow-hidden bg-raised">
        <img
          src={cinema.imageUrl}
          alt={cinema.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
        />
      </div>
      <div className="space-y-2 p-4">
        <h3 className="text-base font-bold text-ink group-hover:text-gold-ink">
          {cinema.name}
        </h3>
        <p className="flex items-start gap-1.5 text-xs text-subtle">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold-ink" aria-hidden="true" />
          <span className="line-clamp-2">{cinema.address}</span>
        </p>
        {cinema.formats?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {cinema.formats.map((fmt) => (
              <Badge key={fmt} tone={fmt} />
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
