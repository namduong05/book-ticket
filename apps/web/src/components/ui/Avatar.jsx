import clsx from 'clsx';

export function Avatar({ name = '?', className }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'inline-flex h-8 w-8 items-center justify-center rounded-full bg-raised border border-outline text-xs font-bold text-gold-ink',
        className
      )}
    >
      {initial}
    </span>
  );
}
