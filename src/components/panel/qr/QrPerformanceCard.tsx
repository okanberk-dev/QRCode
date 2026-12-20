'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Info, Lightbulb, RefreshCw, ScanLine } from 'lucide-react';
import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import {
  QR_PERFORMANCE_DAYS,
  formatQrPercent,
  formatQrRating,
  qrInsightText,
  qrPointLabel,
  type QrInsight,
  type QrPerformance,
  type QrPerformanceDays,
} from '@/lib/qr-performance';

interface QrPerformanceCardProps {
  restaurantId: string;
  locale: 'tr' | 'en';
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; data: QrPerformance };

/** Rows shown before "Tümünü göster". */
const VISIBLE_ROWS = 6;
const REQUEST_TIMEOUT_MS = 15_000;

function isReport(value: unknown): value is QrPerformance {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<QrPerformance>;
  return Array.isArray(v.rows) && !!v.totals && Array.isArray(v.insights);
}

/**
 * "Hangi QR çalışıyor?" — the QR page's report of scans and ratings per QR
 * label. Counts only; follows the active business. Responses are kept per
 * business + period while the page is open, so switching back is instant.
 */
export function QrPerformanceCard({ restaurantId, locale }: QrPerformanceCardProps) {
  const tr = locale === 'tr';
  const [days, setDays] = useState<QrPerformanceDays>(30);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [expanded, setExpanded] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const cacheRef = useRef(new Map<string, QrPerformance>());

  useEffect(() => {
    const key = `${restaurantId}:${days}`;
    // Failed loads are never cached, so "Tekrar dene" always fetches.
    const cached = cacheRef.current.get(key);
    if (cached) {
      setState({ status: 'ok', data: cached });
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    setState({ status: 'loading' });
    fetch(`/api/restaurants/${restaurantId}/qr/performance?days=${days}`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body: unknown = await res.json();
        if (!isReport(body)) throw new Error('bad response');
        cacheRef.current.set(key, body);
        if (!cancelled) setState({ status: 'ok', data: body });
      })
      .catch(() => {
        // A timeout aborts too and is shown as an error; a business or
        // period switch (cleanup) is not.
        if (!cancelled) setState({ status: 'error' });
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [restaurantId, days, reloadTick]);

  useEffect(() => setExpanded(false), [restaurantId, days]);

  const data = state.status === 'ok' ? state.data : null;
  const maxScans = useMemo(() => Math.max(1, ...(data?.rows.map((r) => r.scans) ?? [0])), [data]);
  const empty = !!data && data.totals.scans === 0 && data.totals.ratings === 0;
  const rows = data?.rows ?? [];
  const visibleRows = expanded ? rows : rows.slice(0, VISIBLE_ROWS);

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="qr-performance-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="qr-performance-title" className="pn-card-title text-pn-ink">
            {tr ? 'Hangi QR çalışıyor?' : 'Which QR is working?'}
          </h2>
          <p className="mt-1 text-[13px] leading-[1.55] text-[#737373]">
            {tr
              ? 'Her QR etiketinin kaç kez okutulduğu ve kaç puan getirdiği.'
              : 'How often each QR label was scanned and how many ratings it brought.'}
          </p>
        </div>
        <div
          role="group"
          aria-label={tr ? 'Dönem' : 'Period'}
          className="inline-flex shrink-0 gap-0.5 self-start rounded-full bg-pn-canvas p-[3px]"
        >
          {QR_PERFORMANCE_DAYS.map((d) => {
            const selected = d === days;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={selected}
                onClick={() => setDays(d)}
                className={`min-h-[44px] rounded-full px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent sm:min-h-[32px] ${
                  selected ? 'bg-pn-accent text-white' : 'text-[#525252] hover:text-pn-ink'
                }`}
              >
                {tr ? `${d} gün` : `${d} days`}
              </button>
            );
          })}
        </div>
      </div>

      {state.status === 'loading' && (
        <div className="mt-5 space-y-2" aria-busy="true" aria-label={tr ? 'Rapor yükleniyor' : 'Loading report'}>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => (
              <SkBox key={i} className="h-[68px] rounded-2xl" />
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <SkBox key={i} className="h-[52px] rounded-2xl" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl bg-pn-canvas px-4 py-3 text-[13px] text-[#525252]">
          <AlertTriangle size={16} className="shrink-0 text-[#D92D20]" aria-hidden="true" />
          <span className="min-w-0 flex-1">{tr ? 'Rapor yüklenemedi.' : 'The report could not be loaded.'}</span>
          <button
            type="button"
            onClick={() => setReloadTick((n) => n + 1)}
            className="bz-btn inline-flex min-h-[44px] items-center gap-1.5 sm:min-h-[34px]"
          >
            <RefreshCw size={13} aria-hidden="true" />
            {tr ? 'Tekrar dene' : 'Try again'}
          </button>
        </div>
      )}

      {data && empty && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-pn-canvas px-4 py-4">
          <span className="pn-row-icon" aria-hidden="true">
            <ScanLine size={18} />
          </span>
          <p className="text-[13.5px] leading-[1.55] text-[#525252]">
            {tr
              ? `Son ${days} günde okutma yok. QR’ı masaya ya da kasaya koyduğunuzda okutmalar burada görünür.`
              : `No scans in the last ${days} days. Once your QR is on a table or at the counter, scans show up here.`}
          </p>
        </div>
      )}

      {data && !empty && (
        <>
          <dl className="mt-5 grid grid-cols-3 gap-2">
            <Stat label={tr ? 'Okutma' : 'Scans'} value={data.totals.scans.toLocaleString(tr ? 'tr-TR' : 'en-US')} />
            <Stat label={tr ? 'Puan' : 'Ratings'} value={data.totals.ratings.toLocaleString(tr ? 'tr-TR' : 'en-US')} />
            <Stat label={tr ? 'Puan verme oranı' : 'Rating rate'} value={formatQrPercent(data.totals.conversion, locale)} />
          </dl>

          {data.insights.length > 0 && (
            <ul className="mt-4 divide-y divide-white rounded-2xl bg-pn-canvas">
              {data.insights.map((insight, i) => (
                <InsightRow key={`${insight.kind}-${i}`} insight={insight} locale={locale} />
              ))}
            </ul>
          )}

          {/* Desktop table. */}
          <div className="mt-5 hidden overflow-x-auto lg:block">
            <table className="bz-table w-full">
              <thead>
                <tr>
                  <th>{tr ? 'QR noktası' : 'QR point'}</th>
                  <th>{tr ? 'Okutma' : 'Scans'}</th>
                  <th>{tr ? 'Puan' : 'Ratings'}</th>
                  <th>{tr ? 'Puan verme' : 'Rating rate'}</th>
                  <th>{tr ? 'Ortalama' : 'Average'}</th>
                  <th>{tr ? 'Yorum sayfası açıldı' : 'Review page opened'}</th>
                  <th>{tr ? 'Düşük puan' : 'Low ratings'}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => (
                  <tr key={r.label ?? '__none'}>
                    <td>
                      <div className="flex min-w-[180px] flex-col gap-1.5">
                        <span className="font-medium text-pn-ink">{qrPointLabel(r.label, locale)}</span>
                        <span className="block h-1.5 w-full max-w-[160px] overflow-hidden rounded-full bg-pn-canvas" aria-hidden="true">
                          <span className="block h-full rounded-full bg-pn-accent" style={{ width: `${Math.round((r.scans / maxScans) * 100)}%` }} />
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums">{r.scans}</td>
                    <td className="tabular-nums">{r.ratings}</td>
                    <td className="tabular-nums">{formatQrPercent(r.conversion, locale)}</td>
                    <td className="tabular-nums">{formatQrRating(r.avgRating, locale)}</td>
                    <td className="tabular-nums">{r.redirects}</td>
                    <td className={`tabular-nums ${r.lowRatings > 0 ? 'text-[#D92D20]' : ''}`}>{r.lowRatings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone / tablet rows. */}
          <ul className="mt-5 flex flex-col gap-2 lg:hidden">
            {visibleRows.map((r) => (
              <li key={r.label ?? '__none'} className="pn-row items-start">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-medium text-pn-ink">{qrPointLabel(r.label, locale)}</p>
                  <p className="mt-0.5 text-[12.5px] leading-[1.5] text-[#737373]">
                    {tr
                      ? `${r.scans} okutma · ${r.ratings} puan · ${formatQrPercent(r.conversion, locale)} puan verme`
                      : `${r.scans} scans · ${r.ratings} ratings · ${formatQrPercent(r.conversion, locale)} rating rate`}
                    {r.lowRatings > 0 && (
                      <span className="text-[#D92D20]">{tr ? ` · ${r.lowRatings} düşük` : ` · ${r.lowRatings} low`}</span>
                    )}
                  </p>
                  <span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-white" aria-hidden="true">
                    <span className="block h-full rounded-full bg-pn-accent" style={{ width: `${Math.round((r.scans / maxScans) * 100)}%` }} />
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[16px] font-medium tabular-nums text-pn-ink">{formatQrRating(r.avgRating, locale)}</p>
                  <p className="text-[11.5px] text-[#9A9A9A]">{tr ? 'ortalama' : 'average'}</p>
                </div>
              </li>
            ))}
          </ul>

          {rows.length > VISIBLE_ROWS && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="bz-btn mt-3 inline-flex min-h-[44px] items-center sm:min-h-[36px]"
            >
              {expanded
                ? tr
                  ? 'Daha az göster'
                  : 'Show fewer'
                : tr
                  ? `Tümünü göster (${rows.length})`
                  : `Show all (${rows.length})`}
            </button>
          )}

          <p className="mt-4 flex items-start gap-1.5 text-[12px] leading-[1.55] text-[#9A9A9A]">
            <Info size={13} className="mt-[2px] shrink-0" aria-hidden="true" />
            <span>
              {tr
                ? 'Aynı telefon aynı QR’ı 30 dakika içinde yeniden açarsa bir kez sayılır. Etiketi olmayan QR’lar ve işletmenin yorum bağlantısı tek satırda toplanır. Etiketi garson ya da bölüm adı yaparsanız sonuçları kişi ya da bölüm bazında görürsünüz.'
                : 'A phone reopening the same QR within 30 minutes counts once. QR codes without a label and your review link share one row. Use a waiter or area name as the label to see results per person or area.'}
            </span>
          </p>
        </>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-pn-canvas px-3.5 py-3">
      <dt className="text-[12px] text-[#737373]">{label}</dt>
      <dd className="mt-1 text-[20px] font-medium tabular-nums leading-none text-pn-ink">{value}</dd>
    </div>
  );
}

function InsightRow({ insight, locale }: { insight: QrInsight; locale: 'tr' | 'en' }) {
  const warn = insight.kind === 'unscanned' || insight.kind === 'low_rating' || insight.kind === 'low_conversion';
  return (
    <li className="flex items-start gap-2.5 px-3.5 py-3 text-[13px] leading-[1.55] text-[#525252]">
      {warn ? (
        <AlertTriangle size={15} className="mt-[2px] shrink-0 text-[#B45309]" aria-hidden="true" />
      ) : (
        <Lightbulb size={15} className="mt-[2px] shrink-0 text-pn-ink" aria-hidden="true" />
      )}
      <span>{qrInsightText(insight, locale)}</span>
    </li>
  );
}

export default QrPerformanceCard;
