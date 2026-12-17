import clsx from 'clsx';

export function Avatar({ name = '?', className }) {
  const initial = (name || '?').trim().charAt(0).toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1B2030] border border-[#262C3F] text-xs font-bold text-[#F5B301]',
        className
      )}
    >
      {initial}
    </span>
  );
}
