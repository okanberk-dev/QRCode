'use client';

import { useEffect, useOptimistic, useRef, useState, useTransition, type FormEvent } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Archive, Loader2, Search, X } from 'lucide-react';
import { PulseSelect, Tabs, type PulseSelectOption } from '@/components/ui';
import { CUSTOMER_GROUPS, isCustomerSegment, type CustomerSegment } from '@/lib/customers';
import type { Locale } from '@/lib/translations';

/**
 * Customers toolbar: search, who came in the period, the archive; the groups
 * under them with the rule of the picked one in a sentence. Everything
 * applies at once.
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
  /** Archived customers under the current filters; 0 hides the button. */
  archivedCount: number;
  segmentCounts: Record<'all' | CustomerSegment, number>;
}

const SEARCH_DEBOUNCE_MS = 350;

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
    debounceRef.current = setTimeout(() => pushSearch(value), SEARCH_DEBOUNCE_MS);
  }

  function onSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    pushSearch(typed);
  }

  function clearSearch() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setTyped('');
    pushSearch('');
    inputRef.current?.focus();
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
  const periodOptions: PulseSelectOption[] = PERIODS.map((p) => ({ value: p.key, label: isTr ? p.tr : p.en }));
  const group = CUSTOMER_GROUPS.find((g) => g.key === segment);

  return (
    <div className="@container space-y-2.5" aria-busy={isPending}>
      <div className="flex flex-col gap-2 @min-[40rem]:flex-row @min-[40rem]:items-center">
        <form role="search" onSubmit={onSearchSubmit} className="relative min-w-0 @min-[40rem]:flex-1">
          <Search
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#737373]"
          />
          <input
            type="search"
            ref={inputRef}
            value={typed}
            onChange={(e) => onType(e.target.value)}
            placeholder={isTr ? 'Ad, e-posta, telefon ya da yorum' : 'Name, e-mail, phone or comment'}
            aria-label={isTr ? 'Müşteri ara' : 'Search customers'}
            maxLength={100}
            enterKeyHint="search"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="bz-input h-11 w-full py-0 [&::-webkit-search-cancel-button]:hidden"
            style={{ paddingLeft: 42, paddingRight: 44 }}
          />
          {isPending ? (
            <Loader2
              size={16}
              strokeWidth={2}
              aria-label={isTr ? 'Yükleniyor' : 'Loading'}
              className="absolute right-4 top-1/2 -translate-y-1/2 animate-spin text-[#737373]"
            />
          ) : (
            typed && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={isTr ? 'Aramayı temizle' : 'Clear search'}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-full text-[#737373] hover:text-pn-ink"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )
          )}
        </form>
        <div className="flex gap-2 @min-[40rem]:shrink-0">
          <PulseSelect
            value={period}
            onChange={(value) => navigate({ range: value === 'all' ? null : value })}
            options={periodOptions}
            ariaLabel={isTr ? 'Son gelişine göre' : 'By last visit'}
            className="min-w-0 flex-1 [&>button]:h-11 @min-[40rem]:w-[224px] @min-[40rem]:flex-none"
          />
          {(archivedCount > 0 || showArchived) && (
            <button
              type="button"
              onClick={() => navigate({ showArchived: showArchived ? null : '1' })}
              aria-pressed={showArchived}
              className={`${showArchived ? 'bz-btn-primary' : 'bz-btn'} h-11 shrink-0`}
            >
              <Archive size={16} strokeWidth={2} aria-hidden="true" />
              {isTr ? 'Arşiv' : 'Archive'}
              <span className="opacity-70">{fmt(archivedCount)}</span>
            </button>
          )}
        </div>
      </div>

      <Tabs
        items={[
          { id: 'all', label: isTr ? 'Tümü' : 'All', count: fmt(segmentCounts.all) },
          ...CUSTOMER_GROUPS.map((g) => ({ id: g.key, label: isTr ? g.tr : g.en, count: fmt(segmentCounts[g.key]) })),
        ]}
        active={segment}
        onChange={setSegment}
        ariaLabel={isTr ? 'Müşteri grubu' : 'Customer group'}
        className="max-w-full"
      />
      {group && <p className="text-[13px] leading-[1.45] text-[#737373]">{isTr ? group.ruleTr : group.ruleEn}</p>}
    </div>
  );
}

export default CustomersToolbar;
