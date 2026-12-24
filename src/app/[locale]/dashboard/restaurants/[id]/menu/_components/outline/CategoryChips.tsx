'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EyeOff, Search } from 'lucide-react';
import { useMenuCopy } from '../kit/useMenuCopy';
import { isTempId } from '../menu-merge';
import { useScrollFade } from '../menu-ui';
import type { CategoryShape } from '../menu-types';
import { SearchField } from './SearchField';

/**
 * Category jump chips. `sticky-mobile`: the phone / tablet bar under the
 * topbar with search and filter in the same row (search opens over the chips),
 * so both stay in reach however far the list is scrolled; what was just saved
 * floats under it. `toolbar`: row 2 of the desktop toolbar. The active chip
 * follows the scroll-spy and is kept in view inside the strip only.
 */
export function CategoryChips({
  variant, categories, activeId, onJump, status, filter, search,
}: {
  variant: 'sticky-mobile' | 'toolbar';
  categories: CategoryShape[];
  activeId: string | null;
  onJump: (id: string) => void;
  /** `sticky-mobile`: the save indicator, the filter button and the search text. */
  status?: ReactNode;
  filter?: ReactNode;
  search?: { query: string; onQuery: (q: string) => void; open: boolean; onOpen: (open: boolean) => void };
}) {
  const copy = useMenuCopy();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const searchButton = useRef<HTMLButtonElement | null>(null);
  // Closing the field takes it away: focus goes back to the button that opened it.
  const [refocus, setRefocus] = useState(false);
  useEffect(() => {
    if (!refocus) return;
    setRefocus(false);
    searchButton.current?.focus({ preventScroll: true });
  }, [refocus]);
  const fade = useScrollFade(stripRef, categories.map((c) => `${c.name}:${c.items.length}`).join('\n'));

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !activeId) return;
    const chip = strip.querySelector<HTMLElement>(`[data-chip="${CSS.escape(activeId)}"]`);
    if (!chip) return;
    const left = chip.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + chip.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: Math.max(0, left - 16) });
    }
  }, [activeId]);

  const chips = (
    <div ref={stripRef} className={`no-scrollbar flex min-w-0 flex-1 items-center gap-2 overflow-x-auto ${fade}`}>
      {categories.map((c) => {
        const active = c.id === activeId;
        const count = c.items.filter((i) => !isTempId(i.id)).length;
        return (
          <button
            key={c.id}
            type="button"
            data-chip={c.id}
            onClick={() => onJump(c.id)}
            aria-current={active ? 'true' : undefined}
            aria-label={[copy.fmt.categoryChipLabel(c.name, count), c.isVisible ? null : copy.category.hidden].filter(Boolean).join(', ')}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent ${
              active ? 'bg-pn-accent-soft text-pn-ink' : 'bg-white text-pn-ink hover:bg-[#EDEDED] max-sm:bg-[#F1F1F1]'
            }`}
          >
            {!c.isVisible && <EyeOff size={12} strokeWidth={2} aria-hidden="true" />}
            <span className="max-w-[160px] truncate font-body">{c.name}</span>
          </button>
        );
      })}
    </div>
  );

  if (variant === 'toolbar') return chips;

  const searching = search !== undefined && (search.open || search.query !== '');
  return (
    <div className="sticky top-[72px] z-20 -mx-4 !mt-2 bg-pn-canvas/95 px-4 backdrop-blur sm:-mx-7 sm:px-7 lg:hidden">
      <div className="flex h-[52px] items-center gap-2">
        {searching ? (
          <SearchField
            id="menu-search-compact"
            query={search.query}
            onQuery={search.onQuery}
            onClose={() => {
              search.onOpen(false);
              setRefocus(true);
            }}
            autoFocus={search.open}
            className="min-w-0 flex-1"
          />
        ) : (
          <>
            {search && (
              <button
                ref={searchButton}
                type="button"
                onClick={() => search.onOpen(true)}
                aria-label={copy.outline.openSearch}
                className="pn-icon-btn !h-11 !w-11 shrink-0"
              >
                <Search size={18} aria-hidden="true" />
              </button>
            )}
          </>
        )}
        {filter}
        {!searching && chips}
      </div>
      {status && <div className="absolute right-4 top-full z-10 mt-1.5 sm:right-7">{status}</div>}
    </div>
  );
}
