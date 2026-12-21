import { MapPin } from 'lucide-react';
import { useCity } from '../lib/city.jsx';

const CITIES = [
  { slug: 'ho-chi-minh', name: 'TP.HCM' },
  { slug: 'ha-noi', name: 'Hà Nội' },
];

export function CitySelect({ cities = CITIES }) {
  const { city, setCity } = useCity();

  return (
    <label className="inline-flex items-center gap-1.5 rounded-[12px] border border-outline bg-panel px-2.5 py-1.5 text-xs text-ink">
      <MapPin className="h-3.5 w-3.5 text-gold-ink" aria-hidden="true" />
      <span className="sr-only">Chọn thành phố</span>
      <select
        aria-label="Chọn thành phố"
        value={city}
        onChange={(e) => setCity(e.target.value)}
        className="bg-transparent text-xs font-medium text-ink focus:outline-none"
      >
        {cities.map((c) => (
          <option key={c.slug} value={c.slug} className="bg-panel text-ink">
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
