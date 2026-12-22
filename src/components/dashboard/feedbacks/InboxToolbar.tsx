'use client';

import type { ReactNode } from 'react';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import type { PulseSelectOption } from '@/components/ui';
import { InboxStatusTabs, type InboxTab } from './InboxStatusTabs';
import { INBOX_PLATFORM_FILTER_IDS, platformLabel } from './inbox-format';

/**
 * Toolbar of the review inboxes (owner + admin), the same two rows on every
 * width: [leading · search · Filtreler] and the status tabs. Every filter
 * lives in the sheet the "Filtreler" button opens; the button carries the
 * number of active ones and "Temizle" appears next to it.
 *
 * It sits on the grey canvas (white pills; grey on phones, where the page is
 * white) on the same left and right edge as the cards below. Phones: sticky
 * under the 72px shell bar. lg+: static, the panes below scroll.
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

  /** Show the "Temizle / Clear" button (any filter or a non-default tab active). */
  showClear: boolean;
  onClear: () => void;

  /**
   * Left of the search (owner: review source switch, admin: business chip).
   * Without it the status tabs take that place and the toolbar is one row.
   */
  leading?: ReactNode;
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
  className = '',
}: InboxToolbarProps) {
  const filtersLabel = isTr ? 'Filtreler' : 'Filters';
  const activeLabel = isTr
    ? `${allFiltersCount} aktif filtre`
    : `${allFiltersCount} active ${allFiltersCount === 1 ? 'filter' : 'filters'}`;
  const searchLabel = isTr ? 'Yorum veya müşteri ara' : 'Search reviews or customers';

  return (
    <div
      className={`sticky top-[72px] z-20 bg-pn-canvas/95 px-4 py-3 backdrop-blur max-sm:bg-white/95 sm:px-7 lg:static lg:bg-transparent lg:pb-3 lg:pt-1 lg:backdrop-blur-none ${className}`}
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        {leading ? (
          <div className="flex min-w-0 items-center">{leading}</div>
        ) : (
          <InboxStatusTabs
            tabs={tabs}
            active={activeTab}
            onChange={onTabChange}
            ariaLabel={isTr ? 'Yorum durumu' : 'Review status'}
            controlsId={listId}
            className="min-w-0 md:flex-1"
          />
        )}
        <div className="flex min-w-0 items-center gap-2 md:ml-auto md:w-[min(460px,52%)] xl:w-[min(460px,40%)]">
          <div className="relative min-w-0 flex-1">
            <Search
              size={16}
              strokeWidth={2}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#9A9A9A]"
              aria-hidden="true"
            />
            {/* Explicit classes, not `bz-input`: its padding would run the
                text under the search icon. */}
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              enterKeyHint="search"
              autoComplete="off"
              aria-label={searchLabel}
              placeholder={searchLabel}
              className="h-11 w-full rounded-full border-0 bg-white pl-11 pr-4 text-[16px] text-pn-ink outline-none transition-shadow duration-200 placeholder:text-[#9A9A9A] focus:shadow-[0_0_0_2px_#111110] max-sm:bg-[#F6F6F6] sm:text-[14px] md:h-12"
            />
          </div>
          <button
            type="button"
            onClick={onOpenAllFilters}
            className="relative inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-3 text-[14px] font-medium text-pn-ink transition-colors duration-200 hover:bg-[#EDEDED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink active:scale-[.97] max-sm:w-11 max-sm:bg-[#F6F6F6] max-sm:px-0 md:h-12 md:px-4"
            aria-label={allFiltersCount > 0 ? `${filtersLabel}, ${activeLabel}` : filtersLabel}
          >
            <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            <span className="max-sm:hidden">{filtersLabel}</span>
            {allFiltersCount > 0 && (
              <span
                aria-hidden="true"
                className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-pn-ink px-1.5 text-[12px] font-medium leading-none text-white max-sm:absolute max-sm:-right-0.5 max-sm:-top-0.5 max-sm:ring-2 max-sm:ring-white"
              >
                {allFiltersCount}
              </span>
            )}
          </button>
          {showClear && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#525252] transition-colors duration-200 hover:text-pn-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-ink active:scale-[.97] max-sm:bg-[#F6F6F6] md:h-12 md:w-12"
              aria-label={isTr ? 'Filtreleri temizle' : 'Clear filters'}
              title={isTr ? 'Filtreleri temizle' : 'Clear filters'}
            >
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {leading && (
        <InboxStatusTabs
          tabs={tabs}
          active={activeTab}
          onChange={onTabChange}
          ariaLabel={isTr ? 'Yorum durumu' : 'Review status'}
          controlsId={listId}
          variant="soft"
          className="mt-2"
        />
      )}
    </div>
  );
}

export default InboxToolbar;
