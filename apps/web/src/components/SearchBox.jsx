import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api.js';

export function SearchBox({ onSearch }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setOpen(false);
      return undefined;
    }

    const timer = setTimeout(async () => {
      if (onSearch) {
        onSearch(trimmed);
      }
      try {
        const data = await apiFetch(`/api/movies?q=${encodeURIComponent(trimmed)}&limit=5`);
        setSuggestions(data?.items || []);
        setOpen(true);
        setActiveIdx(-1);
      } catch {
        setSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, onSearch]);

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = query.trim();
    setOpen(false);
    if (activeIdx >= 0 && suggestions[activeIdx]) {
      navigate(`/movies/${suggestions[activeIdx].slug}`);
      return;
    }
    if (trimmed) {
      navigate(`/movies?q=${encodeURIComponent(trimmed)}`);
    }
  }

  function handleKeyDown(e) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="relative w-full max-w-xs">
      <form onSubmit={handleSubmit} role="search">
        <div className="flex items-center gap-2 rounded-[12px] border border-[#262C3F] bg-[#131722] px-3 py-1.5 focus-within:border-[#F5B301]">
          <Search className="h-4 w-4 text-[#9AA3B8]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tìm phim..."
            aria-label="Tìm phim"
            className="w-full bg-transparent text-sm text-[#F3F4F8] placeholder-[#9AA3B8] focus:outline-none"
          />
        </div>
      </form>
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute right-0 left-0 z-40 mt-1 overflow-hidden rounded-[12px] border border-[#262C3F] bg-[#131722] shadow-xl"
        >
          {suggestions.map((m, idx) => (
            <li key={m.id} role="option" aria-selected={idx === activeIdx}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(`/movies/${m.slug}`);
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                  idx === activeIdx ? 'bg-[#1B2030] text-[#F5B301]' : 'text-[#F3F4F8] hover:bg-[#1B2030]'
                }`}
              >
                <span className="truncate">{m.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
