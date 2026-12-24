'use client';

/**
 * Rating volume chart shared by Panel and Analytics (CLAUDE.md §58): thin
 * stacked bars per day (weekly for long windows), redirects vs private
 * feedback, hover tooltip with counts and the day's average. The recharts
 * body loads on demand; the card, legend and totals render immediately.
 */
import { useMemo, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { Segmented } from '@/components/ui/Segmented';
import { MeasuredChart } from './MeasuredChart';
import { peakPoint, type VolumePoint } from '@/lib/volume-series';
import { VOLUME_SERIES_COLOR } from './volume-colors';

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
        (a, p) => ({ feedback: a.feedback + p.feedback, redirects: a.redirects + p.redirects }),
        { feedback: 0, redirects: 0 },
      ),
    [points],
  );
  const peak = peakPoint(points);
  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const empty = totals.feedback + totals.redirects === 0;

  const chart = empty ? (
    <p className="text-[14px] leading-[1.55] text-pn-muted">
      {isTr ? 'Bu dönemde puan yok.' : 'No ratings in this period.'}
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
  // range as a segmented switch, a dot legend with totals, the bars, then
  // the busiest day.
  return (
    <section className={`bz-card p-5 sm:p-6 ${className}`} aria-label={title}>
      <div className="pn-card-head flex-wrap">
        <div className="min-w-0">
          <h2 className="pn-card-title text-pn-ink">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[14px] text-pn-muted">{subtitle}</p>}
        </div>
        {ranges.length > 1 && (
          <Segmented
            items={ranges.map((r) => ({ id: r.key, label: r.label }))}
            value={range?.key ?? ''}
            onChange={setActive}
            ariaLabel={isTr ? 'Grafik aralığı' : 'Chart range'}
          />
        )}
      </div>

      <div className={`flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px] text-pn-muted ${empty ? 'hidden' : 'flex'}`}>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="pn-legend-dot" style={{ background: VOLUME_SERIES_COLOR.redirects }} />
          {isTr ? 'Platforma yönlendirme' : 'Sent to a platform'}
          <span className="font-medium text-pn-ink">{fmt(totals.redirects)}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="pn-legend-dot" style={{ background: VOLUME_SERIES_COLOR.feedback }} />
          {isTr ? 'Geri bildirim' : 'Feedback'}
          <span className="font-medium text-pn-ink">{fmt(totals.feedback)}</span>
        </span>
      </div>

      <div className={empty ? '' : 'mt-4'}>{chart}</div>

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
