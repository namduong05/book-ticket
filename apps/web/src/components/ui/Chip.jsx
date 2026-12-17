import clsx from 'clsx';

export function Chip({ active = false, className, children, ...rest }) {
  return (
    <button
      type="button"
      className={clsx(
        'min-h-[36px] rounded-full border px-3.5 py-1 text-xs font-medium transition',
        active
          ? 'border-[#F5B301] bg-[#F5B301] text-[#1A1300]'
          : 'border-[#262C3F] bg-[#131722] text-[#9AA3B8] hover:border-[#F5B301]/50 hover:text-[#F3F4F8]',
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
