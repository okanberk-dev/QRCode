'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { InboxToolbar } from '@/components/dashboard/feedbacks/InboxToolbar';
import { APSwitch, Modal, PulseSelect } from '@/components/ui';
import { CUSTOMER_GROUPS, customerGroupLabel, isCustomerSegment, type CustomerSegment } from '@/lib/customers';
import type { Locale } from '@/lib/translations';

/**
 * Customers toolbar, the same row as the review inbox: the groups, the search
 * and "Filtreler" (when they last came, the archive), then the rule of the
 * picked group in a sentence. Everything applies at once.
 *
 * The page is a server component: every change writes the URL
 * (`router.replace`) and the server renders the list again. The business
 * (`?restaurantId`, owned by the shell's switcher) is carried over; `page`
 * and `detail` are dropped so the list starts at page 1 and an open panel
 * closes.
 *
 * The URL changes only when the server render is done, so the controls read
 * an optimistic copy of the query: a picked group shows at once, and a second
 * change made while the first is loading builds on it instead of dropping it.
 */

interface CustomersToolbarProps {
  locale: Locale;
  /** Archived customers under the current filters; 0 hides the switch. */
  archivedCount: number;
  segmentCounts: Record<'all' | CustomerSegment, number>;
}

const SEARCH_DEBOUNCE_MS = 350;

const GROUP_ORDER: CustomerSegment[] = ['churned', 'risk', 'loyal', 'vip', 'new'];

const PERIODS = [
  { key: 'all', tr: 'Bütün müşteriler', en: 'All customers' },
  { key: '7d', tr: 'Son 7 günde gelenler', en: 'Came in the last 7 days' },
  { key: '30d', tr: 'Son 30 günde gelenler', en: 'Came in the last 30 days' },
  { key: '90d', tr: 'Son 90 günde gelenler', en: 'Came in the last 90 days' },
] as const;

export function CustomersToolbar({ locale, archivedCount, segmentCounts }: CustomersToolbarProps) {
  const isTr = locale === 'tr';
  const intLocale = isTr ? 'tr-TR' : 'en-US';
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [urlQuery, setOptimisticUrlQuery] = useOptimistic(searchParams.toString());
  // The debounced search runs from a timer; it must build on the latest
  // optimistic query, not the one captured when the key was pressed.
  const urlQueryRef = useRef(urlQuery);
  useEffect(() => {
    urlQueryRef.current = urlQuery;
  });

  const current = new URLSearchParams(urlQuery);
  const segmentRaw = (current.get('segment') ?? '').toLowerCase();
  const segment: 'all' | CustomerSegment = isCustomerSegment(segmentRaw) ? segmentRaw : 'all';
  const periodRaw = current.get('range');
  const period = PERIODS.some((p) => p.key === periodRaw) ? (periodRaw as string) : 'all';
  const showArchivedRaw = current.get('showArchived');
  const showArchived = showArchivedRaw === '1' || showArchivedRaw === 'true';
  // What the server searched for.
  const search = (searchParams.get('search') ?? '').trim();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [typed, setTyped] = useState(search);
  const lastSentRef = useRef(search);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow URL changes made elsewhere (back / forward, another business).
  // While the field has focus the typed text wins, so a slow answer never
  // overwrites it.
  useEffect(() => {
    if (document.activeElement === inputRef.current) return;
    lastSentRef.current = search;
    setTyped(search);
  }, [search]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  function navigate(changes: Record<string, string | null>) {
    const next = new URLSearchParams(urlQueryRef.current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.delete('page');
    next.delete('detail');
    const qs = next.toString();
    startTransition(() => {
      urlQueryRef.current = qs;
      setOptimisticUrlQuery(qs);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function pushSearch(value: string) {
    const trimmed = value.trim().slice(0, 100);
    if (trimmed === lastSentRef.current) return;
    lastSentRef.current = trimmed;
    navigate({ search: trimmed || null });
  }

  function onType(value: string) {
    setTyped(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value) return pushSearch('');
    debounceRef.current = setTimeout(() => pushSearch(value), SEARCH_DEBOUNCE_MS);
  }

  const setSegment = (value: string) =>
    navigate(
      value === 'all'
        ? { segment: null }
        : // "Kayıp" are the ones who have not come for 90 days, so no "came
          // in the last … days" filter can go with it.
          value === 'churned'
          ? { segment: value, range: null }
          : { segment: value },
    );

  const fmt = (n: number) => n.toLocaleString(intLocale);
  const group = CUSTOMER_GROUPS.find((g) => g.key === segment);
  const filterCount = (period !== 'all' ? 1 : 0) + (showArchived ? 1 : 0);
  const clearFilters = () => navigate({ range: null, showArchived: null });

  return (
    // `peer/bar`: the list under it fades while the answer is on its way.
    <div aria-busy={isPending} className="peer/bar">
      <InboxToolbar
        isTr={isTr}
        className="-mx-4 -mb-2 sm:-mx-7"
        tabsLabel={isTr ? 'Müşteri grubu' : 'Customer group'}
        // The ones who stopped coming first: they are what the page is opened for.
        tabs={[
          { id: 'all', label: isTr ? 'Tümü' : 'All', count: segmentCounts.all },
          ...GROUP_ORDER.map((key) => ({
            id: key,
            label: customerGroupLabel(key, locale),
            count: segmentCounts[key] || undefined,
          })),
        ]}
        activeTab={segment}
        onTabChange={setSegment}
        listId="customer-list"
        search={typed}
        onSearchChange={onType}
        searchRef={inputRef}
        searchLabel={isTr ? 'Müşteri ara' : 'Search customers'}
        searchPlaceholder={isTr ? 'Ad, telefon ya da yorum ara' : 'Search name, phone or comment'}
        allFiltersCount={filterCount}
        onOpenAllFilters={() => setFiltersOpen(true)}
        showClear={false}
        onClear={clearFilters}
      />
      {(group || showArchived) && (
        <p className="pb-1 pt-2 text-[14px] leading-[1.45] text-pn-muted">
          {showArchived && `${isTr ? 'Arşivdeki müşteriler.' : 'Archived customers.'} `}
          {group && (isTr ? group.ruleTr : group.ruleEn)}
        </p>
      )}

      {filtersOpen && (
        <Modal
          title={isTr ? 'Filtreler' : 'Filters'}
          onClose={() => setFiltersOpen(false)}
          size={460}
          footer={
            <>
              {filterCount > 0 && (
                <button type="button" onClick={clearFilters} className="bz-btn">
                  {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                </button>
              )}
              <button type="button" onClick={() => setFiltersOpen(false)} className="bz-btn-primary">
                {isTr ? 'Müşterileri göster' : 'Show customers'}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            <div>
              <span id="customer-period" className="mb-1.5 block text-[14px] text-pn-ink">
                {isTr ? 'Son gelişi' : 'Last visit'}
              </span>
              <PulseSelect
                value={period}
                onChange={(value) =>
                  navigate({
                    range: value === 'all' ? null : value,
                    // Nobody who came lately is in "Kayıp".
                    ...(value !== 'all' && segment === 'churned' ? { segment: null } : {}),
                  })
                }
                options={PERIODS.map((p) => ({ value: p.key, label: isTr ? p.tr : p.en }))}
                aria-labelledby="customer-period"
                className="w-full"
              />
            </div>
            {(archivedCount > 0 || showArchived) && (
              <APSwitch
                checked={showArchived}
                onChange={(on) => navigate({ showArchived: on ? '1' : null })}
                label={isTr ? `Arşivdekiler (${fmt(archivedCount)})` : `Archived (${fmt(archivedCount)})`}
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default CustomersToolbar;
