import clsx from 'clsx';
import { Star } from 'lucide-react';

export function RatingStars({ value = 0, onChange, readOnly = false, size = 'md' }) {
  const starSizes = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-6 w-6' };
  const iconSize = starSizes[size] || starSizes.md;

  function handleKeyDown(e, star) {
    if (readOnly || !onChange) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onChange(Math.min(5, star + 1));
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onChange(Math.max(1, star - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onChange(star);
    }
  }

  return (
    <div
      className="inline-flex items-center gap-1"
      role={readOnly ? 'img' : 'radiogroup'}
      aria-label={`Đánh giá ${value} trên 5 sao`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= Math.round(value);
        if (readOnly) {
          return (
            <Star
              key={star}
              className={clsx(
                iconSize,
                filled ? 'fill-[#F5B301] text-[#F5B301]' : 'text-[#262C3F]'
              )}
              aria-hidden="true"
            />
          );
        }
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={value === star}
            aria-label={`${star} sao`}
            onClick={() => onChange?.(star)}
            onKeyDown={(e) => handleKeyDown(e, star)}
            className="rounded p-0.5 focus-visible:outline-2 focus-visible:outline-[#F5B301]"
          >
            <Star
              className={clsx(
                iconSize,
                filled ? 'fill-[#F5B301] text-[#F5B301]' : 'text-[#9AA3B8]'
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
