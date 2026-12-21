import clsx from 'clsx';

const TONE_MAP = {
  P: 'bg-positive/20 text-positive-strong border-positive/40',
  K: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
  T13: 'bg-[#F5B301]/20 text-gold-ink border-[#F5B301]/40',
  T16: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  T18: 'bg-negative/20 text-negative-strong border-negative/40',
  IMAX: 'bg-[#F5B301]/15 text-gold-ink border-[#F5B301]/40',
  FOUR_DX: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  THREE_D: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
  TWO_D: 'bg-raised text-subtle border-outline',
  default: 'bg-raised text-ink border-outline',
};

const LABEL_MAP = {
  TWO_D: '2D',
  THREE_D: '3D',
  FOUR_DX: '4DX',
};

export function Badge({ tone = 'default', children, className }) {
  const key = TONE_MAP[tone] ? tone : 'default';
  const display = children ?? LABEL_MAP[tone] ?? tone;
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold',
        TONE_MAP[key],
        className
      )}
    >
      {display}
    </span>
  );
}
