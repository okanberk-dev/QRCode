'use client';

// "Rapor": a week or a month. One sentence, five calm figures, who came late,
// what to check, then every person's days (CLAUDE.md §68). The period is in
// the address; the arrows are links.
import { useEffect, useState, useTransition, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Loader2, Printer } from 'lucide-react';
import { InfoTip } from '@/components/ui';
import { dayRanges, durationText, type ReportPeriod } from '@/lib/attendance';
import type { PanelLocale, ReportView } from '@/lib/attendance-panel';
import type { OpenDay } from './AttendanceClient';
import { attendanceErrorText, attendanceRequest } from './attendance-client';
import { checkText, COPY, countedText, emptyDaysText, isAhead, periodText, reportSentence } from './attendance-copy';
import { attendanceHref } from './attendance-url';
import { MarkLegend } from './day-mark';
import { DownloadButton } from './DownloadButton';
import PeriodStepper from './PeriodStepper';
import { MonthTable, PersonCards, WeekTable } from './ReportGrid';

interface Props {
  locale: PanelLocale;
  restaurantId: string;
  restaurantName: string;
  view: ReportView;
  graceMinutes: number;
  onOpenDay: (open: OpenDay) => void;
  onError: (text: string | null) => void;
}

const SHOWN = 6;

interface Figure {
  key: 'worked' | 'late' | 'early' | 'absent' | 'leave';
  label: string;
  value: string;
  caption: string | null;
  empty: boolean;
}

function figuresOf(view: ReportView, locale: PanelLocale): Figure[] {
  const t = COPY[locale];
  const { sum } = view;
  const d = (minutes: number) => durationText(minutes, locale);
  const counted = (n: number, text: (n: number) => string) => (n === 0 ? '0' : text(n));
  const leave: Figure = { key: 'leave', label: t.leaveDays, value: counted(sum.leaveCount, t.days), caption: null, empty: sum.leaveCount === 0 };
  if (isAhead(view)) return [leave];
  return [
    { key: 'worked', label: t.worked, value: d(sum.minutes), caption: sum.plannedMinutes > 0 ? t.planned(d(sum.plannedMinutes)) : null, empty: sum.minutes === 0 },
    { key: 'late', label: t.late, value: counted(sum.lateCount, t.times), caption: sum.lateCount > 0 ? d(sum.lateMinutes) : null, empty: sum.lateCount === 0 },
    { key: 'early', label: t.early, value: counted(sum.earlyCount, t.times), caption: sum.earlyCount > 0 ? d(sum.earlyMinutes) : null, empty: sum.earlyCount === 0 },
    { key: 'absent', label: t.absent, value: counted(sum.absentCount, t.days), caption: null, empty: sum.absentCount === 0 },
    leave,
  ];
}

export default function ReportTab({ locale, restaurantId, restaurantName, view, graceMinutes, onOpenDay, onError }: Props) {
  const t = COPY[locale];
  const printing = usePrinting();
  const nobody = view.people.length === 0;
  const Grid = view.period === 'week' ? WeekTable : MonthTable;
  // Switching between week and month stays around the days being looked at.
  const anchor = view.today >= view.from && view.today <= view.to ? view.today : view.from;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2 pb-1.5">
        <div className="flex gap-1 rounded-full bg-white p-1 max-sm:w-full max-sm:bg-[#F6F6F6]" role="group" aria-label={t.periodLabel}>
          {(['week', 'month'] as ReportPeriod[]).map((period) => (
            <Link
              key={period}
              href={attendanceHref(locale, restaurantId, { tab: 'report', period, day: anchor })}
              scroll={false}
              aria-current={view.period === period ? 'true' : undefined}
              className={`inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[14px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:flex-1 sm:min-h-9 ${
                view.period === period ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-[#EDEDED]'
              }`}
            >
              {t[period]}
            </Link>
          ))}
        </div>
        <PeriodStepper locale={locale} restaurantId={restaurantId} view={view} />
        {!nobody && (
          <div className="flex gap-2 max-sm:w-full sm:ml-auto">
            <DownloadButton locale={locale} restaurantId={restaurantId} view={view} onError={onError} className="max-sm:flex-1 max-sm:justify-center" />
            <button type="button" className="bz-btn max-sm:flex-1 max-sm:justify-center" onClick={() => window.print()}>
              <Printer size={16} aria-hidden="true" />
              {t.print}
            </button>
          </div>
        )}
      </div>

      <section className="bz-card p-5 sm:p-6" aria-labelledby="attendance-report">
        <h2 id="attendance-report" className="max-w-3xl text-[22px] font-medium leading-[1.25] tracking-[-0.015em] text-pn-ink sm:text-[28px]">
          {reportSentence(view, locale)}
        </h2>
        {nobody ? (
          <p className="mt-2 text-[14px] leading-[1.55] text-[#737373]">{t.nobody}</p>
        ) : (
          <dl className="mt-5 flex flex-col sm:mt-7 sm:grid sm:grid-cols-3 sm:gap-y-6 lg:grid-cols-[minmax(0,1.35fr)_repeat(4,minmax(0,1fr))]">
            {figuresOf(view, locale).map((figure) => (
              <div
                key={figure.key}
                className="flex min-h-[52px] min-w-0 items-center border-t border-pn-line sm:min-h-0 sm:flex-col sm:items-start sm:border-l sm:border-t-0 sm:pl-4 sm:first:border-l-0 sm:first:pl-0 sm:max-lg:[&:nth-child(4)]:border-l-0 sm:max-lg:[&:nth-child(4)]:pl-0"
              >
                <dt className="flex min-h-[22px] items-center gap-1.5 whitespace-nowrap text-[13px] text-[#525252]">
                  {figure.label}
                  <InfoTip text={countedText(figure.key, graceMinutes, locale)} label={figure.label} isTr={locale === 'tr'} />
                </dt>
                <dd className="ml-auto text-right sm:ml-0 sm:mt-1.5 sm:text-left">
                  <span className={`block whitespace-nowrap text-[18px] font-medium leading-[1.2] tracking-[-0.015em] tabular-nums sm:text-[24px] ${figure.empty ? 'text-[#737373]' : 'text-pn-ink'}`}>
                    {figure.value}
                  </span>
                  {figure.caption && <span className="block text-[13px] leading-[1.4] tabular-nums text-[#737373] sm:mt-1">{figure.caption}</span>}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {!nobody && (
        <>
          {!isAhead(view) && (
            <div className="grid gap-2.5 lg:grid-cols-2">
              <LateCard locale={locale} view={view} />
              <ChecksCard locale={locale} restaurantId={restaurantId} view={view} onOpenDay={onOpenDay} />
            </div>
          )}
          <section className="bz-card hidden p-6 lg:block" aria-label={view.period === 'week' ? t.gridWeek : t.gridMonth}>
            <GridHead title={view.period === 'week' ? t.gridWeek : t.gridMonth}>
              {view.period === 'month' && <MarkLegend locale={locale} view={view} />}
            </GridHead>
            <div className={view.period === 'week' ? 'overflow-x-auto' : undefined}>
              <Grid locale={locale} view={view} onOpenDay={onOpenDay} />
            </div>
          </section>
          <section className="lg:hidden" aria-label={t.gridMonth}>
            <div className="px-1 pb-3 pt-4">
              <h2 className="pn-card-title">{t.gridMonth}</h2>
              <MarkLegend locale={locale} view={view} className="mt-2.5" />
            </div>
            <PersonCards locale={locale} view={view} onOpenDay={onOpenDay} />
          </section>
        </>
      )}

      {printing && (
        <PrintSheet>
          <h1 className="text-[20px] font-medium leading-[1.25]">{t.reportOf(restaurantName)}</h1>
          <p className="mt-0.5 text-[13px] text-[#525252]">
            {periodText(view, locale)}
            {view.period === 'week' && ` ${view.to.slice(0, 4)}`}
          </p>
          <p className="mt-3 text-[14px]">{reportSentence(view, locale)}</p>
          <dl className="mb-4 mt-2 flex flex-wrap gap-x-7 gap-y-1 text-[12px]">
            {figuresOf(view, locale).map((figure) => (
              <div key={figure.key} className="flex gap-1.5">
                <dt className="text-[#525252]">{figure.label}</dt>
                <dd className="font-medium tabular-nums">
                  {figure.value}
                  {figure.caption && <span className="font-normal text-[#525252]"> ({figure.caption})</span>}
                </dd>
              </div>
            ))}
          </dl>
          <Grid locale={locale} view={view} onOpenDay={onOpenDay} print />
          {view.period === 'month' && <MarkLegend locale={locale} view={view} className="mt-4 !text-[11px]" />}
        </PrintSheet>
      )}
    </div>
  );
}

function GridHead({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
      <h2 className="pn-card-title">{title}</h2>
      {children}
    </div>
  );
}

function MoreToggle({ locale, total, open, onToggle }: { locale: PanelLocale; total: number; open: boolean; onToggle: () => void }) {
  const t = COPY[locale];
  if (total <= SHOWN) return null;
  return (
    <button type="button" className="bz-btn bz-btn-sm mt-3" aria-expanded={open} onClick={onToggle}>
      {open ? t.showLess : t.showAll(total)}
    </button>
  );
}

function LateCard({ locale, view }: { locale: PanelLocale; view: ReportView }) {
  const t = COPY[locale];
  const [open, setOpen] = useState(false);
  const most = Math.max(1, ...view.late.map((row) => row.count));
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="attendance-late">
      <h2 id="attendance-late" className="pn-card-title">
        {t.lateTitle}
      </h2>
      {view.late.length === 0 ? (
        <p className="mt-2 text-[14px] leading-[1.55] text-[#737373]">{t.lateEmpty}</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {(open ? view.late : view.late.slice(0, SHOWN)).map((row) => (
            <li key={row.id} className="py-2">
              <div className="flex items-baseline gap-3 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-medium text-pn-ink" title={row.name}>
                  {row.name}
                </span>
                <span className="shrink-0 tabular-nums text-[#737373]">{durationText(row.minutes, locale)}</span>
                <span className="w-[64px] shrink-0 text-right tabular-nums text-pn-ink">{t.times(row.count)}</span>
              </div>
              <span aria-hidden="true" className="pn-share mt-2">
                <span style={{ width: `${Math.max(2, (row.count / most) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      <MoreToggle locale={locale} total={view.late.length} open={open} onToggle={() => setOpen((v) => !v)} />
    </section>
  );
}

function ChecksCard({
  locale,
  restaurantId,
  view,
  onOpenDay,
}: {
  locale: PanelLocale;
  restaurantId: string;
  view: ReportView;
  onOpenDay: (open: OpenDay) => void;
}) {
  const t = COPY[locale];
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // The row goes when the report is there without it.
  const [marking, setMarking] = useState<string | null>(null);
  /** Said at the row: on a phone the top of the page is out of sight here. */
  const [failed, setFailed] = useState<{ from: string; text: string } | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const empty = dayRanges(view.emptyDays);

  const markHoliday = async (range: { from: string; to: string }) => {
    setMarking(range.from);
    setFailed(null);
    try {
      await attendanceRequest(restaurantId, 'holidays', { method: 'POST', body: { ...range, closed: true } });
      startRefresh(() => router.refresh());
    } catch (err) {
      setMarking(null);
      setFailed({ from: range.from, text: attendanceErrorText(err, locale) });
    }
  };

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="attendance-checks">
      <h2 id="attendance-checks" className="pn-card-title">
        {t.checksTitle}
      </h2>
      {view.checks.length === 0 && empty.length === 0 ? (
        <p className="mt-2 text-[14px] leading-[1.55] text-[#737373]">{t.checksEmpty}</p>
      ) : (
        <ul className="pn-list mt-2">
          {empty.map((range) => {
            const busy = marking === range.from && (refreshing || view.emptyDays.includes(range.from));
            return (
              <li key={range.from} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5 text-[14px] leading-[1.45]">
                <span className="min-w-0 flex-1 basis-[200px]">{emptyDaysText(range, locale)}</span>
                <button type="button" className="bz-btn bz-btn-sm inline-flex items-center" disabled={busy} aria-busy={busy || undefined} onClick={() => void markHoliday(range)}>
                  {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                  {t.markHoliday}
                </button>
                {failed?.from === range.from && (
                  <p role="alert" className="basis-full text-[13px] text-[#D92D20]">
                    {failed.text}
                  </p>
                )}
              </li>
            );
          })}
          {(open ? view.checks : view.checks.slice(0, SHOWN)).map((check) => (
            <li key={`${check.kind}|${check.staffId}|${check.day}`}>
              <button
                type="button"
                className="pn-list-row !min-h-12 w-[calc(100%+24px)] !py-2.5 text-left text-[14px] leading-[1.45]"
                onClick={() => onOpenDay({ staffId: check.staffId, day: check.day, add: false })}
              >
                <span className="min-w-0 flex-1">{checkText(check, locale)}</span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[#9A9A9A]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <MoreToggle locale={locale} total={view.checks.length} open={open} onToggle={() => setOpen((v) => !v)} />
    </section>
  );
}

// ─── print ────────────────────────────────────────────────────────────────

const PRINT_HOST_ID = 'bz-hours-print';
const PRINT_CSS = `
@page { size: A4 landscape; margin: 11mm 12mm; }
@media screen { #${PRINT_HOST_ID} { display: none; } }
@media print {
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; }
  body > *:not(#${PRINT_HOST_ID}) { display: none !important; }
  #${PRINT_HOST_ID} * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

/**
 * True while the browser prints this page, from the button or with Ctrl+P.
 * The poster and the number slips print through their own host; then this one
 * stays out of the way.
 */
function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const before = () => {
      if (document.getElementById('bz-print-kit')) return;
      // The sheet has to be on the page before the browser takes its picture.
      flushSync(() => setPrinting(true));
    };
    const after = () => setPrinting(false);
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return printing;
}

function PrintSheet({ children }: { children: ReactNode }) {
  return createPortal(
    <div id={PRINT_HOST_ID} className="text-pn-ink">
      <style>{PRINT_CSS}</style>
      {children}
    </div>,
    document.body,
  );
}
