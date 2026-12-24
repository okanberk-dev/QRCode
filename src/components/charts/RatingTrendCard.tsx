'use client';

import dynamic from 'next/dynamic';
import { MeasuredChart } from './MeasuredChart';
import type { VolumePoint } from '@/lib/volume-series';
import { formatQrRating } from '@/lib/qr-performance';

const RatingTrendCanvas = dynamic(() => import('./RatingTrendCanvas'), {
  ssr: false,
  loading: () => <div className="h-full w-full rounded-[18px] bg-pn-canvas" aria-hidden="true" />,
});

/**
 * How the average rating moved in the period, against the business's target
 * (Business → Profile). The card and its title render at once; the line loads
 * with the chart library.
 */
export function RatingTrendCard({
  points,
  step,
  target,
  isTr,
  className = '',
}: {
  points: VolumePoint[];
  /** Days per point (`ratingTrendStep`). */
  step: 1 | 7 | 30;
  target: number;
  isTr: boolean;
  className?: string;
}) {
  const title = isTr ? 'Ortalama puanın seyri' : 'How your average moved';
  const unit =
    step === 1
      ? isTr
        ? 'Her nokta bir gün'
        : 'One point per day'
      : step === 7
        ? isTr
          ? 'Her nokta bir hafta'
          : 'One point per week'
        : isTr
          ? 'Her nokta 30 gün'
          : 'One point per 30 days';
  // One point is a number, not a line; the KPI above already shows it.
  const enough = points.filter((p) => p.avgRating !== null).length >= 2;

  return (
    <section className={`bz-card flex min-w-0 flex-col p-5 sm:p-6 ${className}`} aria-label={title}>
      <header className="pn-card-head">
        <div className="min-w-0">
          <h2 className="pn-card-title text-pn-ink">{title}</h2>
          {/* The target is named here: a label in the chart lands on the line. */}
          {enough && (
            <p className="mt-0.5 text-[14px] text-pn-muted">
              {unit}
              {isTr
                ? `, kesikli çizgi hedefiniz: ${formatQrRating(target, 'tr')}`
                : `, dashed line is your target: ${formatQrRating(target, 'en')}`}
            </p>
          )}
        </div>
      </header>
      {enough ? (
        <MeasuredChart className="h-[200px] w-full sm:h-[220px]">
          {({ width, height }) => (
            <RatingTrendCanvas width={width} height={height} points={points} target={target} isTr={isTr} />
          )}
        </MeasuredChart>
      ) : (
        <p className="text-[14px] leading-[1.55] text-pn-muted">
          {isTr
            ? 'Çizgi için bu dönemde en az iki ayrı haftadan puan gerekir.'
            : 'The line needs ratings from at least two different weeks.'}
        </p>
      )}
    </section>
  );
}

export default RatingTrendCard;
