import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';

export function ThemeToggle() {
  const [isLight, setIsLight] = useState(() => document.documentElement.dataset.theme === 'light');
  const label = isLight ? 'Bật chế độ tối' : 'Bật chế độ sáng';
  const Icon = isLight ? Moon : Sun;

  function toggleTheme() {
    const nextTheme = isLight ? 'dark' : 'light';
    document.documentElement.dataset.theme = nextTheme;
    setIsLight(!isLight);
    try {
      localStorage.setItem('booktickets-theme', nextTheme);
    } catch {
      // The theme still works for this page when storage is disabled.
    }
  }

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-outline text-ink hover:bg-raised focus-visible:outline-2 focus-visible:outline-gold-ink"
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
