import clsx from 'clsx';
import { Spinner } from './Spinner.jsx';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className,
  children,
  ...rest
}) {
  const variants = {
    primary: 'bg-[#F5B301] text-[#1A1300] hover:bg-[#ffc11a] font-semibold',
    secondary: 'bg-[#1B2030] text-[#F3F4F8] border border-[#262C3F] hover:border-[#F5B301]/60',
    ghost: 'bg-transparent text-[#9AA3B8] hover:text-[#F3F4F8] hover:bg-[#1B2030]',
    danger: 'bg-[#E5484D] text-white hover:bg-[#f0565b]',
  };
  const sizes = {
    sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-[10px]',
    md: 'min-h-[44px] px-4 py-2 text-sm rounded-[12px]',
    lg: 'min-h-[48px] px-6 py-3 text-base rounded-[12px]',
  };

  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center gap-2 transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B301] disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        className
      )}
      {...rest}
    >
      {loading && <Spinner size="sm" />}
      {children}
    </button>
  );
}
