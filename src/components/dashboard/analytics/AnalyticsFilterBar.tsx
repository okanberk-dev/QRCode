'use client';

import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useOptimistic, useState, useTransition } from 'react';
import { Modal, PulseSelect } from '@/components/ui';
import { INBOX_PLATFORM_FILTER_IDS, platformLabel } from '@/components/dashboard/feedbacks/inbox-format';
import { analyticsRange, countDays, MAX_CUSTOM_DAYS, type AnalyticsRange } from '@/lib/period-window';
import { Calendar, Loader2, RotateCcw } from 'lucide-react';

/**
 * Filters of the owner analytics page. The state lives in the address; the
 * server page reads it and runs the queries, this component only draws the
 * controls and writes the address. The business comes from the shell's
 * switcher (`?restaurantId`), so there is no business picker here; the CSV
 * report is in the page header.
 */
type RangeId = Exclude<AnalyticsRange, 'custom'>;

const RANGES: Array<{ id: RangeId; tr: string; en: string }> = [
  { id: '7d', tr: '7 gün', en: '7 days' },
  { id: '30d', tr: '30 gün', en: '30 days' },
  { id: '90d', tr: '90 gün', en: '90 days' },
  { id: '1y', tr: '12 ay', en: '12 months' },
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

  // The same rule the server counts with: a reversed or broken custom range in
  // the address is "30 gün" here too.
  const range = analyticsRange({
    range: current.get('range'),
    customStart: current.get('customStart'),
    customEnd: current.get('customEnd'),
  });
  const platform = current.get('platform') ?? 'all';
  const branch = current.get('branch') ?? 'all';
  const customStart = range === 'custom' ? (current.get('customStart') ?? '') : '';
  const customEnd = range === 'custom' ? (current.get('customEnd') ?? '') : '';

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
  const [customOpen, setCustomOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(customStart);
  const [draftEnd, setDraftEnd] = useState(customEnd);

  useEffect(() => {
    setDraftStart(customStart);
    setDraftEnd(customEnd);
  }, [customStart, customEnd]);

  const draftError = customRangeError(draftStart, draftEnd, isTr);
  const canApply = !!draftStart && !!draftEnd && !draftError;

  const applyCustom = () => {
    if (!canApply) return;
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

  const customActive = range === 'custom';
  const customLabel = customActive
    ? `${shortDate(customStart, isTr)} – ${shortDate(customEnd, isTr)}`
    : isTr
      ? 'Özel'
      : 'Custom';

  const segmentClass = (active: boolean) =>
    `inline-flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[13px] font-medium max-[359px]:px-1 max-[359px]:text-[12px] sm:px-3.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent sm:h-[36px] sm:min-h-0 ${
      active ? 'bg-pn-accent text-white' : 'text-pn-muted hover:bg-pn-canvas hover:text-pn-ink'
    }`;

  const showBranches = !!branches && branches.length > 0;

  return (
    <div
      role="group"
      aria-label={isTr ? 'Analitik filtreleri' : 'Analytics filters'}
      aria-busy={pending}
      className="flex flex-wrap items-center gap-2"
    >
      {/* Period — presets + custom range in one segmented control. */}
      <div
        className={`flex w-full flex-wrap items-center gap-1 bg-white p-1 max-sm:bg-pn-canvas sm:inline-flex sm:w-auto sm:flex-nowrap sm:rounded-full ${
          customActive ? 'rounded-[26px]' : 'rounded-full'
        }`}
        role="group"
        aria-label={isTr ? 'Dönem' : 'Period'}
      >
        {RANGES.map((r) => {
          const active = range === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                updateMany([
                  ['range', r.id === '30d' ? null : r.id],
                  ['customStart', null],
                  ['customEnd', null],
                ]);
              }}
              className={`${segmentClass(active)} min-w-[44px] flex-auto sm:flex-none`}
              aria-pressed={active}
              aria-label={isTr ? `Son ${r.tr}` : `Last ${r.en}`}
            >
              {isTr ? r.tr : r.en}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setCustomOpen(true)}
          // With dates in it the custom segment gets its own row on mobile,
          // so it never squeezes the presets below 44px.
          className={`${segmentClass(customActive)} ${
            customActive ? 'basis-full' : 'flex-auto'
          } sm:flex-none sm:basis-auto`}
          aria-pressed={customActive}
          aria-haspopup="dialog"
          aria-label={
            customActive
              ? isTr
                ? `Özel tarih aralığı: ${customLabel}`
                : `Custom date range: ${customLabel}`
              : isTr
                ? 'Özel tarih aralığı'
                : 'Custom date range'
          }
        >
          <Calendar size={14} className={customActive ? '' : 'max-sm:hidden'} aria-hidden="true" />
          <span>{customLabel}</span>
        </button>
      </div>

      {/* Platform (+ branch) select and the reset / progress slot. On mobile
          the platform select gets its own row when a branch select is shown,
          so neither label is cut off. */}
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
        <PulseSelect
          value={platform}
          onChange={(v) => updateMany([['platform', v]])}
          options={[
            { value: 'all', label: isTr ? 'Tüm platformlar' : 'All platforms' },
            ...PLATFORM_OPTIONS.map((pid) => ({ value: pid, label: platformLabel(pid, isTr) })),
          ]}
          ariaLabel={isTr ? 'Platform' : 'Platform'}
          className={`min-w-0 sm:w-[190px] sm:flex-none ${
            showBranches ? 'basis-full sm:basis-auto' : 'flex-1'
          }`}
        />
        {showBranches && (
          <PulseSelect
            value={branch}
            onChange={(v) => updateMany([['branch', v]])}
            options={[
              { value: 'all', label: isTr ? 'Tüm şubeler' : 'All branches' },
              // "Şube: Merkez" — a bare branch name in the closed select gave
              // no hint of what it filters.
              ...(branches ?? []).map((b) => ({
                value: b,
                label: `${isTr ? 'Şube' : 'Branch'}: ${b}`,
              })),
            ]}
            ariaLabel={isTr ? 'Şube' : 'Branch'}
            className="min-w-0 flex-1 sm:w-[190px] sm:flex-none"
          />
        )}
        {/* One slot for reset and progress: while the page reloads it shows a
            spinner in place of reset, so the toolbar never grows a line. */}
        {pending ? (
          <span
            aria-hidden="true"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 text-[13px] text-pn-muted sm:px-3"
          >
            <Loader2 size={15} className="animate-spin" />
            <span className="hidden sm:inline">{isTr ? 'Güncelleniyor' : 'Updating'}</span>
          </span>
        ) : hasActiveFilter ? (
          <button
            type="button"
            onClick={reset}
            className="bz-btn min-w-[44px] shrink-0 max-sm:px-0"
            aria-label={isTr ? 'Filtreleri temizle' : 'Reset filters'}
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span className="hidden sm:inline">{isTr ? 'Temizle' : 'Reset'}</span>
          </button>
        ) : null}
      </div>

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
            <div className="flex w-full items-center justify-between gap-3">
              {range === 'custom' ? (
                <button type="button" onClick={clearCustom} className="bz-btn">
                  {isTr ? 'Temizle' : 'Clear'}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomOpen(false)}
                  className="bz-btn"
                >
                  {isTr ? 'Vazgeç' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={applyCustom}
                  disabled={!canApply}
                  className="bz-btn-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isTr ? 'Uygula' : 'Apply'}
                </button>
              </div>
            </div>
          }
        >
          <p className="mb-4 text-[14px] text-pn-muted">
            {isTr
              ? 'İlk ve son günü seçin; ikisi de sayılır. En fazla bir yıl.'
              : 'Pick the first and last day; both are counted. One year at most.'}
          </p>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-pn-muted">
                {isTr ? 'İlk gün' : 'First day'}
              </span>
              <input
                type="date"
                value={draftStart}
                onChange={(e) => setDraftStart(e.target.value)}
                className="bz-input"
                max={draftEnd || undefined}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium text-pn-muted">
                {isTr ? 'Son gün' : 'Last day'}
              </span>
              <input
                type="date"
                value={draftEnd}
                onChange={(e) => setDraftEnd(e.target.value)}
                className="bz-input"
                min={draftStart || undefined}
                aria-invalid={draftError ? true : undefined}
                aria-describedby={draftError ? 'analytics-custom-range-error' : undefined}
              />
              {draftError && (
                <span
                  id="analytics-custom-range-error"
                  role="alert"
                  className="text-[13px] text-pn-negative"
                >
                  {draftError}
                </span>
              )}
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
