'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { Modal, PulseSelect, Segmented } from '@/components/ui';
import { INBOX_PLATFORM_FILTER_IDS, platformLabel } from '@/components/dashboard/feedbacks/inbox-format';
import { countDays, MAX_CUSTOM_DAYS, type AnalyticsRange } from '@/lib/period-window';
import { Loader2, SlidersHorizontal } from 'lucide-react';

/**
 * Filters of the owner analytics page. The state lives in the address; the
 * server page reads it and runs the queries, this component only draws the
 * controls and writes the address. The business comes from the shell's
 * switcher (`?restaurantId`), so there is no business picker here; the CSV
 * report is in the page header.
 *
 * One row: the period, then platform (and branch) as selects. Phones keep the
 * period and put the rest behind the filter button.
 */
type RangeId = Exclude<AnalyticsRange, 'custom'>;

/** `short` is what English shows: five spelled-out periods do not fit a phone. */
const RANGES: Array<{ id: RangeId; tr: string; en: string; short: string }> = [
  { id: '7d', tr: '7 gün', en: '7 days', short: '7d' },
  { id: '30d', tr: '30 gün', en: '30 days', short: '30d' },
  { id: '90d', tr: '90 gün', en: '90 days', short: '90d' },
  { id: '1y', tr: '12 ay', en: '12 months', short: '1y' },
];

/** The ten review platforms; ratings of the form itself have none. */
const PLATFORM_OPTIONS = INBOX_PLATFORM_FILTER_IDS.filter((id) => id !== 'buaze_qr');

interface Props {
  isTr: boolean;
  branches?: string[];
}

/** "2026-10-12" → "12 Eki" / "Oct 12" (UTC — the value is a calendar date). */
function shortDate(iso: string, isTr: boolean): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  return new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-US', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(ms));
}

function customRangeError(start: string, end: string, isTr: boolean): string | null {
  if (!start || !end) return null;
  const days = countDays(start, end);
  if (Number.isNaN(days)) return null;
  if (days < 1) {
    return isTr ? 'Son gün ilk günden önce olamaz.' : 'The last day cannot be before the first day.';
  }
  if (days > MAX_CUSTOM_DAYS) {
    return isTr ? 'En fazla bir yıllık aralık seçebilirsiniz.' : 'Pick a range of one year or less.';
  }
  return null;
}

export default function AnalyticsFilterBar({ isTr, branches }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  // The URL only changes once the server render finishes; reflect the click
  // immediately so the pressed segment / select value does not lag behind.
  const [query, setOptimisticQuery] = useOptimistic(params.toString());
  const current = new URLSearchParams(query);

  const range = (current.get('range') as RangeId | 'custom' | null) ?? '30d';
  const platform = current.get('platform') ?? 'all';
  const branch = current.get('branch') ?? 'all';
  const customStart = current.get('customStart') ?? '';
  const customEnd = current.get('customEnd') ?? '';

  // `restaurantId` is the shell's business scope (the business switcher
  // always writes it on this page), not a filter — it must not keep
  // "Temizle" visible, and resetting must not drop it.
  const hasActiveFilter = range !== '30d' || platform !== 'all' || branch !== 'all';

  const navigate = (next: URLSearchParams) => {
    const qs = next.toString();
    startTransition(() => {
      setOptimisticQuery(qs);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  };

  const updateMany = (entries: Array<[string, string | null]>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of entries) {
      if (value && value !== 'all') next.set(key, value);
      else next.delete(key);
    }
    navigate(next);
  };

  const reset = () => {
    const next = new URLSearchParams();
    const scoped = params.get('restaurantId');
    if (scoped) next.set('restaurantId', scoped);
    navigate(next);
  };

  // Custom range dialog (Modal primitive: focus trap, ESC, scroll lock).
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(customStart);
  const [draftEnd, setDraftEnd] = useState(customEnd);

  useEffect(() => {
    setDraftStart(customStart);
    setDraftEnd(customEnd);
  }, [customStart, customEnd]);

  const draftError = customRangeError(draftStart, draftEnd, isTr);
  const [pressed, setPressed] = useState(false);
  const missing = pressed && (!draftStart || !draftEnd);
  const customError = draftError ?? (missing ? (isTr ? 'İlk ve son günü seçin.' : 'Pick the first and last day.') : null);

  const applyCustom = () => {
    if (!draftStart || !draftEnd || draftError) {
      setPressed(true);
      return;
    }
    setPressed(false);
    updateMany([
      ['range', 'custom'],
      ['customStart', draftStart],
      ['customEnd', draftEnd],
    ]);
    setCustomOpen(false);
  };

  const clearCustom = () => {
    updateMany([
      ['range', null],
      ['customStart', null],
      ['customEnd', null],
    ]);
    setCustomOpen(false);
  };

  const customActive = range === 'custom' && !!customStart && !!customEnd;
  const period: AnalyticsRange = customActive ? 'custom' : range === 'custom' ? '30d' : range;
  const pickPeriod = (id: AnalyticsRange) => {
    if (id === 'custom') {
      setCustomOpen(true);
      return;
    }
    updateMany([
      ['range', id === '30d' ? null : id],
      ['customStart', null],
      ['customEnd', null],
    ]);
  };

  const showBranches = !!branches && branches.length > 0;
  const hiddenFilters = (platform !== 'all' ? 1 : 0) + (branch !== 'all' ? 1 : 0);

  const platformSelect = (className: string, labelledBy?: string) => (
    <PulseSelect
      value={platform}
      onChange={(v) => updateMany([['platform', v]])}
      options={[
        { value: 'all', label: isTr ? 'Tüm platformlar' : 'All platforms' },
        ...PLATFORM_OPTIONS.map((pid) => ({ value: pid, label: platformLabel(pid, isTr) })),
      ]}
      ariaLabel={labelledBy ? undefined : 'Platform'}
      aria-labelledby={labelledBy}
      className={className}
    />
  );
  const branchSelect = (className: string, labelledBy?: string) =>
    showBranches && (
      <PulseSelect
        value={branch}
        onChange={(v) => updateMany([['branch', v]])}
        options={[
          { value: 'all', label: isTr ? 'Tüm şubeler' : 'All branches' },
          // "Şube: Merkez" — a bare branch name in the closed select gave
          // no hint of what it filters.
          ...(branches ?? []).map((b) => ({ value: b, label: `${isTr ? 'Şube' : 'Branch'}: ${b}` })),
        ]}
        ariaLabel={labelledBy ? undefined : isTr ? 'Şube' : 'Branch'}
        aria-labelledby={labelledBy}
        className={className}
      />
    );

  return (
    <div
      role="group"
      aria-label={isTr ? 'Analitik filtreleri' : 'Analytics filters'}
      aria-busy={pending}
      className="flex min-w-0 items-center gap-1 md:flex-wrap md:gap-2"
    >
      <Segmented<AnalyticsRange>
        items={[
          ...RANGES.map((r) => ({
            id: r.id as AnalyticsRange,
            label: isTr ? r.tr : r.short,
            ariaLabel: isTr ? `Son ${r.tr}` : `Last ${r.en}`,
          })),
          {
            id: 'custom' as const,
            label: isTr ? 'Özel' : 'Custom',
            ariaLabel: customActive
              ? isTr
                ? `Özel tarih aralığı: ${shortDate(customStart, isTr)} – ${shortDate(customEnd, isTr)}`
                : `Custom date range: ${shortDate(customStart, isTr)} – ${shortDate(customEnd, isTr)}`
              : isTr
                ? 'Özel tarih aralığı'
                : 'Custom date range',
          },
        ]}
        value={period}
        onChange={pickPeriod}
        ariaLabel={isTr ? 'Dönem' : 'Period'}
        // Five choices and the filter button in one row of a phone.
        className="max-md:min-w-0 max-md:flex-1 max-md:[&>*]:flex-1 max-md:[&>*]:!px-1.5 max-[359px]:[&>*]:!px-0.5 max-[359px]:[&>*]:!text-[13px]"
      />
      {customActive && (
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          className="min-h-11 shrink-0 px-2 text-[14px] text-pn-ink underline underline-offset-4 max-md:hidden"
        >
          {isTr ? 'Tarihleri değiştir' : 'Change the dates'}
        </button>
      )}

      <div className="hidden items-center gap-2 md:flex">
        {platformSelect('w-[190px]')}
        {branchSelect('w-[190px]')}
        {/* One slot for clear and progress, so the row never grows a line. */}
        {pending ? (
          <Loader2 size={16} className="mx-3 animate-spin text-pn-muted" aria-hidden="true" />
        ) : hasActiveFilter ? (
          <button
            type="button"
            onClick={reset}
            className="min-h-11 px-2 text-[14px] text-pn-ink underline underline-offset-4"
          >
            {isTr ? 'Filtreleri temizle' : 'Clear filters'}
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => setFiltersOpen(true)}
        aria-haspopup="dialog"
        aria-label={
          hiddenFilters > 0
            ? isTr
              ? `Filtreler, ${hiddenFilters} aktif`
              : `Filters, ${hiddenFilters} active`
            : isTr
              ? 'Filtreler'
              : 'Filters'
        }
        className="pn-quiet-btn relative !text-pn-ink md:hidden"
      >
        {pending ? (
          <Loader2 size={18} className="animate-spin" aria-hidden="true" />
        ) : (
          <SlidersHorizontal size={18} aria-hidden="true" />
        )}
        {hiddenFilters > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-pn-ink px-1.5 text-[12px] font-medium leading-none text-white"
          >
            {hiddenFilters}
          </span>
        )}
      </button>

      {filtersOpen && (
        <Modal
          title={isTr ? 'Filtreler' : 'Filters'}
          onClose={() => setFiltersOpen(false)}
          size={460}
          footer={
            <>
              {hiddenFilters > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    updateMany([
                      ['platform', null],
                      ['branch', null],
                    ])
                  }
                  className="bz-btn"
                >
                  {isTr ? 'Filtreleri temizle' : 'Clear filters'}
                </button>
              )}
              <button type="button" onClick={() => setFiltersOpen(false)} className="bz-btn-primary">
                {isTr ? 'Sonuçları göster' : 'Show results'}
              </button>
            </>
          }
        >
          <div className="space-y-5">
            <div>
              <span id="analytics-platform" className="mb-1.5 block text-[14px] text-pn-ink">
                Platform
              </span>
              {platformSelect('w-full', 'analytics-platform')}
            </div>
            {showBranches && (
              <div>
                <span id="analytics-branch" className="mb-1.5 block text-[14px] text-pn-ink">
                  {isTr ? 'Şube' : 'Branch'}
                </span>
                {branchSelect('w-full', 'analytics-branch')}
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Always mounted so screen readers hear the change; takes no space. */}
      <span role="status" aria-live="polite" className="sr-only">
        {pending ? (isTr ? 'Güncelleniyor' : 'Updating') : ''}
      </span>

      {customOpen && (
        <Modal
          title={isTr ? 'Özel tarih aralığı' : 'Custom date range'}
          ariaLabel={isTr ? 'Özel tarih aralığı' : 'Custom date range'}
          onClose={() => setCustomOpen(false)}
          size={420}
          footer={
            <>
              {range === 'custom' && (
                <button type="button" onClick={clearCustom} className="bz-btn">
                  {isTr ? 'Son 30 güne dön' : 'Back to 30 days'}
                </button>
              )}
              <button type="button" onClick={applyCustom} className="bz-btn-primary">
                {isTr ? 'Tarihleri uygula' : 'Apply dates'}
              </button>
            </>
          }
        >
          <p className="mb-4 text-[14px] text-pn-muted">
            {isTr
              ? 'En çok bir yıl seçebilirsiniz.'
              : 'One year at most.'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] text-pn-ink">
                {isTr ? 'İlk gün' : 'First day'}
              </span>
              <input
                type="date"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
                className="bz-input w-full min-w-0"
                max={draftEnd || undefined}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] text-pn-ink">
                {isTr ? 'Son gün' : 'Last day'}
              </span>
              <input
                type="date"
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="bz-input w-full min-w-0"
                min={draftStart || undefined}
                aria-invalid={customError ? true : undefined}
                aria-describedby={customError ? 'analytics-custom-range-error' : undefined}
              />
            </label>
          </div>
          {customError && (
            <p id="analytics-custom-range-error" role="alert" className="mt-2 text-[14px] text-pn-negative">
              {customError}
            </p>
          )}
        </Modal>
      )}
    </div>
  );
}
