import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import { InfoTip } from '@/components/ui/InfoTip';
import VolumeChart from '@/components/charts/VolumeChart';
import { VOLUME_SERIES_COLOR } from '@/components/charts/volume-colors';
import type { ChangeText } from '@/lib/feedback-metrics';
import { peakPoint, type VolumePoint } from '@/lib/volume-series';

/**
 * The owner home's headline card (docs/design/DASHBOARD_DESIGN.md §5.4): the
 * period's average rating, the three counts it is made of and the ratings per
 * day. The title is the period itself and switches it, so what the numbers are
 * about is read first and nothing repeats it. The two counts that are also bar
 * colours carry the colour dot, so the chart needs no legend and no number is
 * written twice.
 */
export interface OverviewStat {
  key: string;
  label: string;
  info?: string;
  value: string;
  change?: ChangeText | null;
  /** Grey line when there is no change to show. */
  caption?: string;
  /** The bar series this number counts. */
  series?: keyof typeof VOLUME_SERIES_COLOR;
}

function ChangePill({ change }: { change: ChangeText }) {
  const cls = change.tone === 'good' ? 'pn-change--up' : change.tone === 'bad' ? 'pn-change--down' : 'pn-change--flat';
  return (
    <span className={`pn-change ${cls}`}>
      {change.arrow === '↑' && <ArrowUpRight size={14} aria-hidden="true" />}
      {change.arrow === '↓' && <ArrowDownRight size={14} aria-hidden="true" />}
      {change.arrow && <span className="sr-only">{change.arrow}</span>}
      {change.text}
    </span>
  );
}

export function RatingOverviewCard({
  period,
  average,
  stats,
  points,
  comparedTo,
  openHref,
  openLabel,
  isTr,
  className = '',
}: {
  /** The card's title: the period, as the switch that changes it. */
  period: ReactNode;
  average: OverviewStat;
  stats: OverviewStat[];
  points: VolumePoint[];
  /** "önceki 30 güne göre": what every change pill compares against. */
  comparedTo: string;
  openHref: string;
  openLabel: string;
  isTr: boolean;
  className?: string;
}) {
  const locale = isTr ? 'tr' : 'en';
  const peak = peakPoint(points);

  const label = (stat: OverviewStat): ReactNode => (
    <dt className="flex min-h-[22px] items-center gap-1.5 whitespace-nowrap text-[13px] leading-[1.3] text-pn-muted">
      {stat.series && (
        <span aria-hidden="true" className="pn-legend-dot shrink-0" style={{ background: VOLUME_SERIES_COLOR[stat.series] }} />
      )}
      <span>{stat.label}</span>
      {stat.info && <InfoTip text={stat.info} label={stat.label} isTr={isTr} />}
    </dt>
  );

  return (
    <section className={`bz-card min-w-0 p-5 sm:p-6 ${className}`} aria-labelledby="home-overview">
      <header className="pn-card-head !mb-5">
        <h2 id="home-overview" className="pn-card-title text-pn-ink">
          {period}
        </h2>
        <Link href={openHref} className="pn-arrow-btn" aria-label={openLabel}>
          <ArrowUpRight size={18} aria-hidden="true" />
        </Link>
      </header>

      {/* By the card's own width, not the screen's (the side menu may be open):
          narrow — the average, then one row per count; middle — the average
          over three columns; wide — four columns that share the bottom line. */}
      <div className="@container">
      <dl className="flex flex-col @min-[440px]:grid @min-[440px]:grid-cols-3 @min-[620px]:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <div className="min-w-0 pb-5 @min-[440px]:col-span-3 @min-[620px]:col-span-1 @min-[620px]:pb-0 @min-[620px]:pr-5">
          {label(average)}
          {/* Whole number and decimal in one colour: in a rating the decimal
              is the part that moves. */}
          <dd className="pn-num mt-1.5 text-[56px] leading-none text-pn-ink @min-[440px]:text-[64px]">{average.value}</dd>
          <dd className="mt-3 flex min-h-[26px] flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug text-pn-muted">
            {average.change ? <ChangePill change={average.change} /> : average.caption}
            {average.change && <span>{comparedTo}</span>}
          </dd>
        </div>
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="flex min-h-[48px] min-w-0 items-center border-t border-pn-line @min-[440px]:min-h-0 @min-[440px]:flex-col @min-[440px]:items-start @min-[440px]:justify-end @min-[440px]:border-l @min-[440px]:border-t-0 @min-[440px]:pl-4 @max-[620px]:[&:nth-child(2)]:border-l-0 @max-[620px]:[&:nth-child(2)]:pl-0"
          >
            {label(stat)}
            <dd className="ml-auto text-[20px] font-medium leading-none text-pn-ink @min-[440px]:ml-0 @min-[440px]:mt-2 @min-[440px]:text-[32px]">
              <PanoNumber value={stat.value} locale={locale} />
            </dd>
            <dd className="flex min-w-[84px] justify-end text-[13px] leading-snug text-pn-muted @min-[440px]:mt-3 @min-[440px]:min-h-[26px] @min-[440px]:min-w-0 @min-[440px]:justify-start">
              {stat.change ? <ChangePill change={stat.change} /> : stat.caption}
            </dd>
          </div>
        ))}
      </dl>
      </div>

      <VolumeChart
        bare
        title={isTr ? 'Günlere göre puanlar' : 'Ratings per day'}
        ranges={[{ key: 'scope', label: '', points }]}
        isTr={isTr}
        className="mt-6"
        heightClassName="h-[180px] sm:h-[240px]"
      />
      {peak && (
        <p className="mt-2 text-[13px] text-pn-muted">
          {isTr ? 'En yoğun' : 'Busiest'}: <span className="text-pn-ink">{peak.longLabel}</span>,{' '}
          {peak.total.toLocaleString(isTr ? 'tr-TR' : 'en-US')} {isTr ? 'puan' : peak.total === 1 ? 'rating' : 'ratings'}
        </p>
      )}
    </section>
  );
}

export default RatingOverviewCard;
