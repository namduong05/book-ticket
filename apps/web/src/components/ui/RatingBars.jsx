export function RatingBars({ distribution = {}, total = 0 }) {
  return (
    <div className="space-y-1.5">
      {[5, 4, 3, 2, 1].map((star) => {
        const count = distribution[star] || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <div key={star} className="flex items-center gap-2 text-xs text-[#9AA3B8]">
            <span className="w-6 text-right font-medium text-[#F3F4F8]">{star}★</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#1B2030]">
              <div
                className="h-full rounded-full bg-[#F5B301]"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="w-8 text-right">{count}</span>
          </div>
        );
      })}
    </div>
  );
}
