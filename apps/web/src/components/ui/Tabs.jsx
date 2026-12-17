import clsx from 'clsx';

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="inline-flex rounded-[12px] border border-[#262C3F] bg-[#131722] p-1">
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={clsx(
              'min-h-[36px] rounded-[8px] px-4 py-1.5 text-sm font-medium transition',
              active
                ? 'bg-[#F5B301] text-[#1A1300] font-semibold'
                : 'text-[#9AA3B8] hover:text-[#F3F4F8]'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
