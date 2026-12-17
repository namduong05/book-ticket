import { MapPin } from 'lucide-react';
import { useCity } from '../lib/city.jsx';

const CITIES = [
  { slug: 'ho-chi-minh', name: 'TP.HCM' },
  { slug: 'ha-noi', name: 'Hà Nội' },
];

export function CitySelect({ cities = CITIES }) {
  const { city, setCity } = useCity();

  return (
    <label className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#262C3F] bg-[#131722] px-2.5 py-1.5 text-xs text-[#F3F4F8]">
      <MapPin className="h-3.5 w-3.5 text-[#F5B301]" aria-hidden="true" />
      <span className="sr-only">Chọn thành phố</span>
      <select
        aria-label="Chọn thành phố"
        value={city}
        onChange={(e) => setCity(e.target.value)}
        className="bg-transparent text-xs font-medium text-[#F3F4F8] focus:outline-none"
      >
        {cities.map((c) => (
          <option key={c.slug} value={c.slug} className="bg-[#131722] text-[#F3F4F8]">
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
