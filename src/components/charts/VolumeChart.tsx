'use client';

/**
 * Rating volume chart shared by Panel and Analytics (CLAUDE.md §58): thin
 * stacked bars per day (weekly for long windows): private notes, opened
 * review pages and ratings alone; hover tooltip with counts and the day's
 * average. The recharts
 * body loads on demand; the card, legend and totals render immediately.
 */
import { useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { MeasuredChart } from './MeasuredChart';
import { peakPoint, type VolumePoint } from '@/lib/volume-series';
import { VOLUME_SERIES, VOLUME_SERIES_COLOR, VOLUME_SERIES_LABEL } from './volume-colors';

const VolumeChartCanvas = dynamic(() => import('./VolumeChartCanvas'), {
  ssr: false,
  loading: () => <div className="h-full w-full rounded-[18px] bg-pn-canvas" aria-hidden="true" />,
});


export interface VolumeRange {
  key: string;
  label: string;
  points: VolumePoint[];
}

export interface VolumeChartProps {
  title: string;
  subtitle?: string;
  ranges: VolumeRange[];
  defaultRange?: string;
  footer?: ReactNode;
  isTr?: boolean;
  heightClassName?: string;
  /** Only the bars, for a card that has its own title, legend and totals. */
  bare?: boolean;
  className?: string;
}

export function VolumeChart({
  title,
  subtitle,
  ranges,
  defaultRange,
  footer,
  isTr = true,
  heightClassName = 'h-[220px] sm:h-[260px]',
  bare = false,
  className = '',
}: VolumeChartProps) {
  const [active, setActive] = useState(defaultRange ?? ranges[0]?.key);
  const range = ranges.find((r) => r.key === active) ?? ranges[0];
  const points = useMemo(() => range?.points ?? [], [range]);
  const totals = useMemo(
    () =>
      points.reduce(
        (a, p) => ({
          feedback: a.feedback + p.feedback,
          redirects: a.redirects + p.redirects,
          ratingOnly: a.ratingOnly + p.ratingOnly,
        }),
        { feedback: 0, redirects: 0, ratingOnly: 0 },
      ),
    [points],
  );
  const peak = peakPoint(points);
  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const empty = totals.feedback + totals.redirects + totals.ratingOnly === 0;

  const chart = empty ? (
    <p className="rounded-[18px] bg-pn-canvas px-4 py-10 text-center text-[14px] text-pn-muted">
      {isTr ? 'Bu dönemde puan yok. Müşteriler QR ile puan verdikçe burada görünür.' : 'No ratings in this period. They appear here as customers rate through the QR.'}
    </p>
  ) : (
    <MeasuredChart className={`w-full ${heightClassName}`}>
      {({ width, height }) => <VolumeChartCanvas width={width} height={height} points={points} isTr={isTr} />}
    </MeasuredChart>
  );

  if (bare) {
    return (
      <div className={`min-w-0 ${className}`} role="group" aria-label={title}>
        {chart}
      </div>
    );
  }

  // Card (docs/design/DASHBOARD_DESIGN.md §5.9): title over a grey line, the
  // range as pills on a grey track, a dot legend with totals, the bars, then
  // the busiest day.
  return (
    <section className={`bz-card p-5 sm:p-6 ${className}`} aria-label={title}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="pn-card-title text-pn-ink">{title}</h2>
          {subtitle && <p className="mt-1 text-[13px] text-pn-muted">{subtitle}</p>}
        </div>
        {ranges.length > 1 && (
          <div role="group" aria-label={isTr ? 'Grafik aralığı' : 'Chart range'} className="inline-flex gap-0.5 rounded-full bg-pn-canvas p-1">
            {ranges.map((r) => {
              const on = r.key === range?.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setActive(r.key)}
                  className={`min-h-[36px] rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent-hover ${
                    on ? 'bg-pn-accent text-white' : 'text-pn-muted hover:text-pn-ink'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-pn-muted">
        {/* "Rated only" appears once there is such a rating. */}
        {VOLUME_SERIES.filter((key) => key !== 'ratingOnly' || totals.ratingOnly > 0).map((key) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="pn-legend-dot" style={{ background: VOLUME_SERIES_COLOR[key] }} />
            {isTr ? VOLUME_SERIES_LABEL[key].tr : VOLUME_SERIES_LABEL[key].en}
            <span className="font-medium text-pn-ink">{fmt(totals[key])}</span>
          </span>
        ))}
      </div>

      <div className="mt-4">{chart}</div>

      {(peak || footer) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px] text-pn-muted">
          {peak ? (
            <span>
              {isTr ? 'En yoğun' : 'Busiest'}: <span className="text-pn-ink">{peak.longLabel}</span>, {fmt(peak.total)}{' '}
              {isTr ? 'puan' : peak.total === 1 ? 'rating' : 'ratings'}
            </span>
          ) : (
            <span />
          )}
          {footer}
        </div>
      )}
    </section>
  );
}

export default VolumeChart;
