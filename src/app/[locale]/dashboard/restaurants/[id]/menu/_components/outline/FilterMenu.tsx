'use client';

import { ListFilter } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from '@/components/ui';
import { useMenuCopy } from '../kit/useMenuCopy';
import { MENU_FILTERS, type MenuFilter } from '../menu-filter';
import { MENU_TOUCH } from '../menu-ui';

/**
 * The one filter of the outline (single-select, whole-menu counts): a round
 * button on phones, a named one in the toolbar. Filters that match nothing are
 * left out, and with nothing to filter the button is gone. The active filter
 * is written on the button and in the line over the list (`ContextBar`).
 */
export function FilterMenu({
  value, onChange, counts, compact = false,
}: {
  value: MenuFilter;
  onChange: (f: MenuFilter) => void;
  counts: Record<Exclude<MenuFilter, 'all'>, number>;
  compact?: boolean;
}) {
  const copy = useMenuCopy();
  const shown = MENU_FILTERS.filter((f) => counts[f] > 0 || f === value);
  if (shown.length === 0 && value === 'all') return null;
  const active = value !== 'all';
  const name = active ? `${copy.outline.filtersLabel}: ${copy.outline.filters[value]}` : copy.outline.filtersLabel;
  return (
    <PulseMenu
      className={`min-w-[220px] ${MENU_TOUCH}`}
      trigger={
        compact ? (
          <button
            type="button"
            aria-label={name}
            className={`pn-icon-btn !h-11 !w-11 shrink-0 ${active ? '!bg-pn-accent-soft' : ''}`}
          >
            <ListFilter size={18} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" aria-label={name} className="bz-btn shrink-0">
            <ListFilter size={16} aria-hidden="true" />
            {active ? copy.outline.filters[value] : copy.outline.filtersLabel}
          </button>
        )
      }
    >
      <PulseMenuItem selected={!active} onSelect={() => onChange('all')}>
        {copy.outline.filters.all}
      </PulseMenuItem>
      {shown.map((f) => (
        <PulseMenuItem key={f} selected={value === f} onSelect={() => onChange(value === f ? 'all' : f)}>
          {copy.outline.filters[f]} <span className="tabular-nums text-pn-muted">{counts[f]}</span>
        </PulseMenuItem>
      ))}
    </PulseMenu>
  );
}
