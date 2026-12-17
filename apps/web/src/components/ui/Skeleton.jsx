import clsx from 'clsx';

export function Skeleton({ variant = 'card', className }) {
  if (variant === 'poster') {
    return (
      <div
        className={clsx(
          'aspect-[2/3] w-full animate-pulse rounded-[16px] bg-[#1B2030]',
          className
        )}
      />
    );
  }
  if (variant === 'row') {
    return (
      <div className={clsx('h-12 w-full animate-pulse rounded-[12px] bg-[#1B2030]', className)} />
    );
  }
  return (
    <div
      className={clsx('h-40 w-full animate-pulse rounded-[16px] bg-[#1B2030]', className)}
    />
  );
}
