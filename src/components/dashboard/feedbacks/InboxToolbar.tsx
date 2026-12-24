'use client';

import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { PulseSelectOption } from '@/components/ui';
import { InboxStatusTabs, type InboxTab } from './InboxStatusTabs';
import { INBOX_PLATFORM_FILTER_IDS, platformLabel } from './inbox-format';

/**
 * Toolbar of the review inboxes (owner + admin) and the customer list: one row with the status tabs,
 * the search and the "Filtreler" button. Every filter lives in the sheet that
 * button opens; it carries the number of active ones. Below lg the search is an
 * icon that opens into the row, so the first review stays high on the screen.
 *
 * It sits on the canvas on the same left and right edge as the cards below.
 * Phones: sticky under the 72px shell bar. lg+: static, the panes below scroll.
 */

export interface InboxToolbarProps {
  isTr: boolean;

  tabs: InboxTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  /** id of the list region the tabs filter (`aria-controls`). */
  listId?: string;

  search: string;
  onSearchChange: (value: string) => void;

  /** Number of active filters, shown on the button. */
  allFiltersCount: number;
  /** Opens the filter sheet (date, rating, platform, state). */
  onOpenAllFilters: () => void;

  /** Show "Temizle / Clear" beside the filter button (from lg; the sheet has its own). */
  showClear: boolean;
  onClear: () => void;

  /** A row of its own over the tabs (admin: the business the list is limited to). */
  leading?: ReactNode;
  /** The search field, for a page that moves the focus there ("/"). */
  searchRef?: RefObject<HTMLInputElement | null>;
  /** Words for a list that is not reviews (customers). */
  searchLabel?: string;
  searchPlaceholder?: string;
  tabsLabel?: string;
  /** Only the tabs: the open one has nothing to search or filter. */
  tabsOnly?: boolean;
  /** Extra classes for the wrapper (e.g. `hidden lg:block` on mobile detail). */
  className?: string;
}

export function platformFilterOptions(isTr: boolean): PulseSelectOption[] {
  return [
    { value: 'all', label: isTr ? 'Tüm platformlar' : 'All platforms' },
    ...INBOX_PLATFORM_FILTER_IDS.map((id) => ({ value: id, label: platformLabel(id, isTr) })),
  ];
}

export function ratingFilterOptions(isTr: boolean): PulseSelectOption[] {
  return [
    { value: 'all', label: isTr ? 'Tüm puanlar' : 'All ratings' },
    { value: 'low', label: isTr ? '1–3 ★ düşük' : '1–3 ★ low' },
    { value: 'positive', label: isTr ? '4–5 ★ yüksek' : '4–5 ★ high' },
    { value: '5', label: '5 ★' },
    { value: '4', label: '4 ★' },
    { value: '3', label: '3 ★' },
    { value: '2', label: '2 ★' },
    { value: '1', label: '1 ★' },
  ];
}

export function dateFilterOptions(isTr: boolean): PulseSelectOption[] {
  return [
    { value: 'all', label: isTr ? 'Tüm zamanlar' : 'All time' },
    { value: '1', label: isTr ? 'Bugün' : 'Today' },
    { value: '7', label: isTr ? 'Son 7 gün' : 'Last 7 days' },
    { value: '30', label: isTr ? 'Son 30 gün' : 'Last 30 days' },
  ];
}

export function InboxToolbar({
  isTr,
  tabs,
  activeTab,
  onTabChange,
  listId,
  search,
  onSearchChange,
  allFiltersCount,
  onOpenAllFilters,
  showClear,
  onClear,
  leading,
  searchRef,
  searchLabel = isTr ? 'Yorum ya da müşteri ara' : 'Search reviews or customers',
  searchPlaceholder = isTr ? 'Yorum ya da isim ara' : 'Search text or name',
  tabsLabel = isTr ? 'Yorum durumu' : 'Review status',
  tabsOnly = false,
  className = '',
}: InboxToolbarProps) {
  const filtersLabel = isTr ? 'Filtreler' : 'Filters';
  const activeLabel = isTr
    ? `${allFiltersCount} aktif filtre`
    : `${allFiltersCount} active ${allFiltersCount === 1 ? 'filter' : 'filters'}`;

  const [searchOpen, setSearchOpen] = useState(false);
  const ownInputRef = useRef<HTMLInputElement>(null);
  const inputRef = searchRef ?? ownInputRef;
  const openerRef = useRef<HTMLButtonElement>(null);
  const showField = !tabsOnly && (searchOpen || search !== '');
  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  };
  const closeSearch = () => {
    onSearchChange('');
    setSearchOpen(false);
    requestAnimationFrame(() => openerRef.current?.focus());
  };

  return (
    <div
      className={`sticky top-[72px] z-20 bg-pn-canvas px-4 pb-2 pt-1 sm:px-7 sm:pb-3 lg:static lg:bg-transparent lg:pt-0 ${className}`}
    >
      {leading && <div className="mb-2 flex min-w-0 items-center">{leading}</div>}
      <div className="flex min-w-0 items-center gap-1 lg:gap-2">
        {/* The strip shrinks and scrolls; the buttons keep their place. */}
        <div className={`flex min-w-0 flex-1 ${showField ? 'max-lg:hidden' : ''}`}>
          <InboxStatusTabs
            tabs={tabs}
            active={activeTab}
            onChange={onTabChange}
            ariaLabel={tabsLabel}
            controlsId={listId}
          />
        </div>
        {!showField && !tabsOnly && (
          <button
            ref={openerRef}
            type="button"
            onClick={openSearch}
            className="pn-quiet-btn !text-pn-ink lg:hidden"
            aria-label={searchLabel}
          >
            <Search size={18} aria-hidden="true" />
          </button>
        )}
        {!tabsOnly && (
          <>
            <div
              role="search"
              className={`relative min-w-0 max-lg:flex-1 lg:block lg:w-[210px] xl:w-[280px] ${showField ? '' : 'max-lg:hidden'}`}
            >
              <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-pn-muted"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') closeSearch();
                }}
                enterKeyHint="search"
                autoComplete="off"
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                className="bz-input h-11 !min-h-0 w-full !pl-11 !pr-11 lg:h-[42px] lg:!pr-4 [&::-webkit-search-cancel-button]:hidden"
              />
              <button
                type="button"
                onClick={closeSearch}
                className="pn-quiet-btn absolute right-0 top-0 hover:!bg-transparent focus-visible:!bg-transparent lg:hidden"
                aria-label={isTr ? 'Aramayı kapat' : 'Close the search'}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenAllFilters}
              className="relative inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full text-[14px] font-medium text-pn-ink transition-colors duration-200 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pn-ink xl:h-[42px] xl:bg-white xl:px-4 xl:hover:bg-[#EDEDED]"
              aria-label={allFiltersCount > 0 ? `${filtersLabel}, ${activeLabel}` : filtersLabel}
            >
              <SlidersHorizontal size={18} aria-hidden="true" />
              <span className="max-xl:hidden">{filtersLabel}</span>
              {allFiltersCount > 0 && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-pn-ink px-1.5 text-[12px] font-medium leading-none text-white max-xl:absolute max-xl:right-0 max-xl:top-0"
                >
                  {allFiltersCount}
                </span>
              )}
            </button>
          </>
        )}
        {showClear && !tabsOnly && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 shrink-0 px-2 text-[14px] text-pn-ink underline underline-offset-4 max-lg:hidden"
          >
            {isTr ? 'Temizle' : 'Clear'}
          </button>
        )}
      </div>
    </div>
  );
}

export default InboxToolbar;
