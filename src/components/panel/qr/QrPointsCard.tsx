'use client';

import { useState, type ReactNode } from 'react';
import { AlertTriangle, ChevronRight, Info, Lightbulb, Link2, MoreHorizontal, Printer, RefreshCw } from 'lucide-react';
import { PulseMenu } from '@/components/ui/PulseMenu';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import {
  QR_PERFORMANCE_DAYS,
  attachQrStats,
  formatQrPercent,
  formatQrRating,
  qrInsightText,
  qrPointLabel,
  sumQrTotals,
  type QrInsight,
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

/**
 * The QR page's one list (CLAUDE.md §66): every code with its picture, how
 * often it was scanned, how many ratings it brought, and printing — instead
 * of a report table on top of a separate card grid that named the same codes
 * a second time. The whole row opens the code's details.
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
  // The tips name codes, so they need one business and its whole report.
  const insights = !businessName && reportList.length === 1 ? reportList[0].insights : [];
  const quiet = !loading && status === 'ok' && totals.scans === 0 && totals.ratings === 0;
  const fmt = (n: number) => n.toLocaleString(tr ? 'tr-TR' : 'en-US');

  const summary: Array<{ label: string; value: string }> = [
    { label: tr ? 'Okutma' : 'Scans', value: fmt(totals.scans) },
    { label: tr ? 'Puan' : 'Ratings', value: fmt(totals.ratings) },
    { label: tr ? 'Puan verme oranı' : 'Rating rate', value: formatQrPercent(totals.conversion, locale) },
    { label: tr ? 'Ortalama puan' : 'Average rating', value: formatQrRating(totals.avgRating, locale) },
  ];

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="qr-points-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="qr-points-title" className="pn-card-title min-h-[44px] pt-1 text-pn-ink">
          {tr ? 'Hangi QR çalışıyor?' : 'Which QR is working?'}
        </h2>
        <div role="group" aria-label={tr ? 'Dönem' : 'Period'} className="inline-flex shrink-0 gap-0.5 rounded-full bg-pn-canvas p-1">
          {QR_PERFORMANCE_DAYS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={d === days}
              onClick={() => onDaysChange(d)}
              className={`min-h-[36px] rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent max-sm:min-h-[44px] ${
                d === days ? 'bg-pn-accent text-white' : 'text-[#525252] hover:text-pn-ink'
              }`}
            >
              {tr ? `${d} gün` : `${d} days`}
            </button>
          ))}
        </div>
      </header>

      {status === 'error' ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[14px] text-[#525252]" role="alert">
          <AlertTriangle size={17} className="shrink-0 text-[#D92D20]" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {tr ? 'Okutma ve puan sayıları yüklenemedi. QR kodlarınız aşağıda.' : 'Scan and rating numbers could not be loaded. Your QR codes are below.'}
          </span>
          <button type="button" onClick={reload} className="bz-btn bz-btn-sm max-sm:min-h-[44px]">
            <RefreshCw size={14} aria-hidden="true" />
            {tr ? 'Tekrar dene' : 'Try again'}
          </button>
        </div>
      ) : (
        <dl className="mt-4 grid grid-cols-2 gap-y-5 sm:mt-2 sm:grid-cols-4">
          {summary.map((s, i) => (
            <div key={s.label} className={`min-w-0 ${i % 2 ? 'border-l border-pn-line pl-4' : ''} ${i > 0 ? 'sm:border-l sm:border-pn-line sm:pl-5' : ''}`}>
              <dt className="text-[13px] text-[#525252]">{s.label}</dt>
              <dd className="pn-num mt-2 text-[28px] leading-none text-pn-ink sm:text-[32px]">
                {loading ? <SkBox className="h-8 w-16" /> : s.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {quiet && (
        <p className="mt-4 text-[14px] leading-[1.55] text-[#525252]">
          {tr
            ? `Son ${days} günde okutma yok. QR kodunuz masada ya da kasada durduğu sürece okutmalar burada görünür.`
            : `No scans in the last ${days} days. Once your QR is on a table or at the counter, scans show up here.`}
        </p>
      )}
      {insights.length > 0 && (
        <ul className="mt-5 flex flex-col gap-2.5">
          {insights.map((insight, i) => (
            <InsightRow key={`${insight.kind}-${i}`} insight={insight} locale={locale} />
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <div className="mt-5" role="table" aria-label={tr ? 'QR kodları' : 'QR codes'}>
          <div role="rowgroup" className="hidden lg:block">
            <div role="row" className={`${GRID} border-b border-pn-line pb-2.5 text-[13px] text-[#737373]`}>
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
                <div role="row" key={`rest:${restaurantId}:${stats.label ?? ''}`} className={`${ROW} text-[#525252]`}>
                  <span role="cell" className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-[#F1F1F1] max-sm:bg-white" aria-hidden="true">
                      <Link2 size={18} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium text-pn-ink">{qrPointLabel(stats.label, locale)}</span>
                      <span className="block text-[13px] leading-snug text-[#737373]">
                        {[
                          businessName?.(restaurantId),
                          stats.label === null
                            ? tr ? 'Yorum bağlantınızdan ya da etiketsiz bir koddan' : 'From your review link or an unlabelled code'
                            : tr ? 'Bu kod listenizde yok, basılmış hâli çalışıyor' : 'Not in your list any more; the printed code still works',
                        ].filter(Boolean).join(', ')}
                      </span>
                      <span className="mt-0.5 block text-[13px] text-[#525252] lg:hidden">{numbersLine(stats, locale)}</span>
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

      <p className="mt-5 flex items-start gap-2 text-[13px] leading-[1.55] text-[#737373]">
        <Info size={14} className="mt-[3px] shrink-0" aria-hidden="true" />
        <span>
          {tr
            ? 'Aynı telefon aynı kodu 30 dakika içinde yeniden açarsa bir kez sayılır. Etikete bölüm adı verirseniz (Teras, Bar, Paket) sonuçları bölüm bölüm görürsünüz.'
            : 'A phone reopening the same code within 30 minutes counts once. Name labels after areas (Terrace, Bar, Takeaway) to see results per area.'}
        </span>
      </p>
    </section>
  );
}

const GRID = 'grid grid-cols-[minmax(0,1fr)_84px_84px_104px_92px_172px] items-center gap-x-4';
const ROW = `relative flex min-h-[76px] items-center gap-3 py-3 lg:grid lg:grid-cols-[minmax(0,1fr)_84px_84px_104px_92px_172px] lg:gap-x-4`;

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
          {sub && <span className="block truncate text-[13px] text-[#737373]">{sub}</span>}
          {showNumbers && (
            <span className="mt-0.5 block text-[13px] text-[#525252] lg:hidden">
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
        <span role="cell" className="hidden text-right text-[13px] text-[#737373] lg:col-span-4 lg:block">
          {tr ? 'Aynı etiketli kodla birlikte sayılıyor' : 'Counted with the code of the same label'}
        </span>
      ) : (
        <Numbers stats={stats} locale={locale} />
      )}
      <span role="cell" className="relative z-[1] flex shrink-0 items-center justify-end gap-1.5">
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
            <button type="button" className="bz-btn-icon inline-flex shrink-0 items-center justify-center max-sm:!h-11 max-sm:!w-11" aria-label={tr ? `${name}: diğer işlemler` : `${name}: more actions`}>
              <MoreHorizontal size={17} />
            </button>
          }
          className="min-w-[230px]"
        >
          {menu}
        </PulseMenu>
        <ChevronRight size={17} className="hidden text-[#A3A3A3] lg:block" aria-hidden="true" />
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
  const muted = none ? 'text-[#A3A3A3]' : 'text-pn-ink';
  return (
    <>
      <span role="cell" className={`${cell} ${muted}`}>{stats?.scans ?? 0}</span>
      <span role="cell" className={`${cell} ${muted}`}>{stats?.ratings ?? 0}</span>
      <span role="cell" className={`${cell} ${muted}`}>{formatQrPercent(stats?.conversion ?? null, locale)}</span>
      <span role="cell" className={`${cell} font-medium ${muted}`}>{formatQrRating(stats?.avgRating ?? null, locale)}</span>
    </>
  );
}

function InsightRow({ insight, locale }: { insight: QrInsight; locale: 'tr' | 'en' }) {
  const warn = insight.kind !== 'top';
  return (
    <li className="flex items-start gap-2.5 text-[14px] leading-[1.5] text-[#404040]">
      {warn ? (
        <AlertTriangle size={16} className="mt-[3px] shrink-0 text-[#B45309]" aria-hidden="true" />
      ) : (
        <Lightbulb size={16} className="mt-[3px] shrink-0 text-pn-ink" aria-hidden="true" />
      )}
      <span>{qrInsightText(insight, locale)}</span>
    </li>
  );
}

export default QrPointsCard;
