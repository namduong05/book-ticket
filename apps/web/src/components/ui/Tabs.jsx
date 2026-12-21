import clsx from 'clsx';

export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" className="inline-flex rounded-[12px] border border-outline bg-panel p-1">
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
                : 'text-subtle hover:text-ink'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
