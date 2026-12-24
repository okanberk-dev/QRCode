'use client';

import { useState, type ReactNode } from 'react';
import { ChevronDown, Link2, MoreHorizontal, Printer } from 'lucide-react';
import { PulseMenu, PulseMenuItem } from '@/components/ui/PulseMenu';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import {
  QR_PERFORMANCE_DAYS,
  attachQrStats,
  formatQrPercent,
  formatQrRating,
  qrInsightText,
  qrPointLabel,
  qrTotalsText,
  sumQrTotals,
  type QrListItem,
  type QrPerformanceDays,
  type QrPointRow,
} from '@/lib/qr-performance';
import { QrGlyph } from './QrGlyph';
import { QR_PLATFORM_LABELS, qrCodeName } from './qr-shared';
import type { QrPerformanceState } from './useQrPerformance';

/** A saved QR code as the list shows it. */
export interface QrPointItem extends QrListItem {
  id: string;
  qrUrl: string;
  platform: string | null;
  darkColor?: string | null;
  lightColor?: string | null;
}

/** Rows shown before "Tümünü göster". */
const VISIBLE_ROWS = 12;
/** Remarks under the list. */
const MAX_HINTS = 2;

/**
 * The QR page's one list (CLAUDE.md §66): every code with its picture, how
 * often it was scanned, how many ratings it brought, and printing. The title is
 * the period, the line under it the total, then the codes, most scanned first.
 * The whole row opens the code's details.
 */
export function QrPointsCard<T extends QrPointItem>({
  items,
  performance,
  days,
  onDaysChange,
  businessName,
  locale,
  onOpen,
  onPrint,
  menuItems,
}: {
  items: T[];
  performance: QrPerformanceState;
  days: QrPerformanceDays;
  onDaysChange: (days: QrPerformanceDays) => void;
  /** Business of a row; set only when the list spans several businesses. */
  businessName?: (restaurantId: string) => string;
  locale: 'tr' | 'en';
  onOpen: (item: T, stats: QrPointRow | null) => void;
  onPrint: (item: T) => void;
  /** The "…" menu of a row. */
  menuItems: (item: T) => ReactNode;
}) {
  const tr = locale === 'tr';
  const [expanded, setExpanded] = useState(false);
  const { status, reports, reload } = performance;
  const loading = status === 'loading';
  const reportList = Object.values(reports);
  const totals = sumQrTotals(reportList.map((r) => r.totals));
  const { rows, rest } = attachQrStats(items, reports);
  const visible = expanded ? rows : rows.slice(0, VISIBLE_ROWS);
  // The remarks name codes, so they need one business and its whole report.
  // "Most scanned" is left out: that code stands first in the list.
  const insights =
    !businessName && reportList.length === 1
      ? reportList[0].insights.filter((insight) => insight.kind !== 'top').slice(0, MAX_HINTS)
      : [];
  const quiet = !loading && status === 'ok' && totals.scans === 0 && totals.ratings === 0;
  const periodName = (d: QrPerformanceDays) => (tr ? `Son ${d} gün` : `Last ${d} days`);

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="qr-points-title">
      <h2 id="qr-points-title" className="pn-card-title text-pn-ink">
        <PulseMenu
          align="start"
          trigger={
            <button type="button" className="pn-title-btn">
              {periodName(days)}
              <ChevronDown size={18} aria-hidden="true" />
            </button>
          }
        >
          {QR_PERFORMANCE_DAYS.map((d) => (
            <PulseMenuItem key={d} selected={d === days} onSelect={() => onDaysChange(d)}>
              {periodName(d)}
            </PulseMenuItem>
          ))}
        </PulseMenu>
      </h2>

      {status === 'error' ? (
        <p className="mt-1.5 text-[14px] leading-[1.5] text-pn-muted" role="alert">
          {tr ? 'Okutma ve puan sayıları yüklenemedi. ' : 'Scan and rating numbers could not be loaded. '}
          <button
            type="button"
            onClick={reload}
            className="relative font-medium text-pn-ink underline underline-offset-4 outline-none before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] focus-visible:ring-2 focus-visible:ring-pn-accent"
          >
            {tr ? 'Yeniden dene' : 'Try again'}
          </button>
        </p>
      ) : loading ? (
        <SkBox className="mt-2 h-[17px] w-64 max-w-full" />
      ) : (
        <p className="mt-1.5 text-[14px] leading-[1.5] text-pn-muted" aria-live="polite">
          {quiet
            ? tr ? 'Bu dönemde okutma yok.' : 'No scans in this period.'
            : qrTotalsText(totals, locale)}
        </p>
      )}

      {rows.length > 0 && (
        <div className="mt-2 lg:mt-5" role="table" aria-label={tr ? 'QR kodları' : 'QR codes'}>
          <div role="rowgroup" className="hidden lg:block">
            <div role="row" className={`${GRID} border-b border-pn-line pb-2.5 text-[13px] text-pn-muted`}>
              <span role="columnheader">{tr ? 'QR kodu' : 'QR code'}</span>
              <span role="columnheader" className="text-right">{tr ? 'Okutma' : 'Scans'}</span>
              <span role="columnheader" className="text-right">{tr ? 'Puan' : 'Ratings'}</span>
              <span role="columnheader" className="text-right">{tr ? 'Puan verme' : 'Rating rate'}</span>
              <span role="columnheader" className="text-right">{tr ? 'Ortalama' : 'Average'}</span>
              <span role="columnheader"><span className="sr-only">{tr ? 'İşlemler' : 'Actions'}</span></span>
            </div>
          </div>
          <div role="rowgroup" className="pn-list">
            {visible.map(({ item, stats, countedAbove }) => (
              <PointRow
                key={item.id}
                item={item}
                stats={stats}
                countedAbove={countedAbove}
                loading={loading}
                showNumbers={status !== 'error'}
                business={businessName?.(item.restaurantId)}
                locale={locale}
                onOpen={() => onOpen(item, stats)}
                onPrint={() => onPrint(item)}
                menu={menuItems(item)}
              />
            ))}
            {(expanded || rows.length <= VISIBLE_ROWS) &&
              rest.map(({ restaurantId, stats }) => (
                <div role="row" key={`rest:${restaurantId}:${stats.label ?? ''}`} className={`${ROW} text-pn-muted`}>
                  <span role="cell" className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-pn-line" aria-hidden="true">
                      <Link2 size={18} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-pn-ink">{qrPointLabel(stats.label, locale)}</span>
                      <span className="block truncate text-[13px] text-pn-muted">
                        {[
                          businessName?.(restaurantId),
                          stats.label === null
                            ? null
                            : tr ? 'Listeden kaldırıldı' : 'Removed from the list',
                        ].filter(Boolean).join(', ')}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-pn-muted lg:hidden">{numbersLine(stats, locale)}</span>
                    </span>
                  </span>
                  <Numbers stats={stats} locale={locale} />
                  <span role="cell" className="hidden lg:block" />
                </div>
              ))}
          </div>
        </div>
      )}

      {rows.length > VISIBLE_ROWS && (
        <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="bz-btn mt-3">
          {expanded ? (tr ? 'Daha az göster' : 'Show fewer') : tr ? `Tümünü göster (${rows.length})` : `Show all (${rows.length})`}
        </button>
      )}

      <div className="mt-6 max-w-[80ch] space-y-1.5 text-[13px] leading-[1.55] text-pn-muted">
        {insights.map((insight, i) => (
          <p key={`${insight.kind}-${i}`} className="text-[14px] text-pn-ink">
            {qrInsightText(insight, locale)}
          </p>
        ))}
        <p>
          {tr
            ? 'Aynı telefon aynı kodu 30 dakika içinde yeniden açarsa bir kez sayılır.'
            : 'A phone that opens the same code again within 30 minutes counts once.'}
        </p>
      </div>
    </section>
  );
}

const GRID = 'grid grid-cols-[minmax(0,1fr)_84px_84px_104px_92px_144px] items-center gap-x-4';
const ROW = `relative flex min-h-[72px] items-center gap-2 py-3 lg:grid lg:grid-cols-[minmax(0,1fr)_84px_84px_104px_92px_144px] lg:gap-x-4`;

function PointRow({
  item,
  stats,
  countedAbove,
  loading,
  showNumbers,
  business,
  locale,
  onOpen,
  onPrint,
  menu,
}: {
  item: QrPointItem;
  stats: QrPointRow | null;
  countedAbove: boolean;
  loading: boolean;
  showNumbers: boolean;
  business?: string;
  locale: 'tr' | 'en';
  onOpen: () => void;
  onPrint: () => void;
  menu: ReactNode;
}) {
  const tr = locale === 'tr';
  const name = qrCodeName(item, locale);
  // A code pinned to a platform says which page it suggests.
  const target = item.platform && item.tableNumber ? QR_PLATFORM_LABELS[item.platform] ?? item.platform : null;
  const sub = [business, target].filter(Boolean).join(', ');
  return (
    <div role="row" className={ROW}>
      <span role="cell" className="flex min-w-0 flex-1 items-center gap-3.5">
        <QrGlyph
          url={item.qrUrl}
          dark={item.darkColor}
          light={item.lightColor}
          className="h-12 w-12 shrink-0 rounded-[10px] ring-1 ring-pn-line"
        />
        <span className="min-w-0 flex-1">
          {/* The name's hit area covers the row; the buttons sit above it. */}
          <button
            type="button"
            onClick={onOpen}
            className="block max-w-full truncate text-left text-[15px] font-medium text-pn-ink outline-none after:absolute after:inset-0 after:rounded-[16px] after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-pn-accent"
            aria-label={tr ? `${business ? `${business}, ` : ''}${name}: ayrıntılar` : `${business ? `${business}, ` : ''}${name}: details`}
          >
            {name}
          </button>
          {sub && <span className="block truncate text-[13px] text-pn-muted">{sub}</span>}
          {showNumbers && (
            <span className="mt-0.5 block text-[13px] text-pn-muted lg:hidden">
              {loading && !stats
                ? tr ? 'Sayılar yükleniyor' : 'Loading numbers'
                : countedAbove
                  ? tr ? 'Aynı etiketli kodla birlikte sayılıyor' : 'Counted with the code of the same label'
                  : numbersLine(stats, locale)}
            </span>
          )}
        </span>
      </span>
      {!showNumbers ? (
        <span role="cell" className="hidden lg:col-span-4 lg:block" />
      ) : loading && !stats ? (
        <span role="cell" className="hidden lg:col-span-4 lg:block">
          <SkBox className="h-4 w-full" />
        </span>
      ) : countedAbove ? (
        <span role="cell" className="hidden text-right text-[13px] text-pn-muted lg:col-span-4 lg:block">
          {tr ? 'Aynı etiketli kodla birlikte sayılıyor' : 'Counted with the code of the same label'}
        </span>
      ) : (
        <Numbers stats={stats} locale={locale} />
      )}
      <span role="cell" className="relative z-[1] -mr-3 flex shrink-0 items-center justify-end">
        <button
          type="button"
          onClick={onPrint}
          aria-label={tr ? `${name}: masa kartı ve çıkartma yazdır` : `${name}: print table cards and stickers`}
          // Phones print from the details or the "…" menu.
          className="bz-btn bz-btn-sm max-sm:!hidden"
        >
          <Printer size={15} aria-hidden="true" />
          {tr ? 'Yazdır' : 'Print'}
        </button>
        <PulseMenu
          trigger={
            <button type="button" className="pn-quiet-btn" aria-label={tr ? `${name}: diğer işlemler` : `${name}: more actions`}>
              <MoreHorizontal size={18} aria-hidden="true" />
            </button>
          }
          className="min-w-[230px]"
        >
          {menu}
        </PulseMenu>
      </span>
    </div>
  );
}

/** "45 okutma, 33 puan, ort. 4,5" */
function numbersLine(stats: QrPointRow | null, locale: 'tr' | 'en'): string {
  const scans = stats?.scans ?? 0;
  const ratings = stats?.ratings ?? 0;
  const avg = stats?.avgRating ? formatQrRating(stats.avgRating, locale) : null;
  return locale === 'tr'
    ? `${scans} okutma, ${ratings} puan${avg ? `, ort.\u00A0${avg}` : ''}`
    : `${scans} ${scans === 1 ? 'scan' : 'scans'}, ${ratings} ${ratings === 1 ? 'rating' : 'ratings'}${avg ? `, avg\u00A0${avg}` : ''}`;
}

/** Desktop number columns; phones read them as one line under the name. */
function Numbers({ stats, locale }: { stats: QrPointRow | null; locale: 'tr' | 'en' }) {
  const cell = 'hidden text-right text-[15px] lg:block';
  const none = !stats || (stats.scans === 0 && stats.ratings === 0);
  const muted = none ? 'text-pn-muted' : 'text-pn-ink';
  return (
    <>
      <span role="cell" className={`${cell} ${muted}`}>{stats?.scans ?? 0}</span>
      <span role="cell" className={`${cell} ${muted}`}>{stats?.ratings ?? 0}</span>
      <span role="cell" className={`${cell} ${muted}`}>{formatQrPercent(stats?.conversion ?? null, locale)}</span>
      <span role="cell" className={`${cell} font-medium ${muted}`}>{formatQrRating(stats?.avgRating ?? null, locale)}</span>
    </>
  );
}

export default QrPointsCard;
