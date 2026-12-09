import { categoryName } from '../../utils/format';

type CategoryFilterProps = {
  categories: string[];
  selected: string;
  counts: Record<string, number>;
  totalCount: number;
  visibleCount: number;
  onSelect: (category: string) => void;
};

export function CategoryFilter({
  categories,
  selected,
  counts,
  totalCount,
  visibleCount,
  onSelect,
}: CategoryFilterProps) {
  const items = ['ALL', ...categories];

  return (
    <div className="mb-5 space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter invitation designs">
        {items.map(item => {
          const active = selected === item;
          const count = item === 'ALL' ? totalCount : counts[item.toUpperCase()] || 0;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onSelect(item)}
              aria-pressed={active}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-medium transition duration-100 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62836c] focus-visible:ring-offset-2 ${
                active
                  ? 'bg-[var(--forest)] text-white'
                  : 'border border-[var(--line)] bg-white text-[#50634d] hover:border-[#b7c4b2]'
              }`}
            >
              <span>{item === 'ALL' ? 'All designs' : categoryName(item)}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-xs ${
                  active ? 'bg-white/20 text-white' : 'bg-[var(--forest-soft)] text-[var(--muted)]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-[var(--muted)]" aria-live="polite">
        Showing {visibleCount} {visibleCount === 1 ? 'design' : 'designs'}
        {selected !== 'ALL' ? ` in ${categoryName(selected)}` : ''}.
      </p>
    </div>
  );
}
