'use client';

/**
 * Recharts body of RatingTrendCard, loaded on demand like the volume chart.
 * One line (the average of each week or month) and the business's own target
 * as a dashed line, so "is my rating rising?" and "am I above my target?" are
 * read off the same picture. Pointing anywhere shows the nearest point.
 */
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import type { VolumePoint } from '@/lib/volume-series';
import { formatQrRating } from '@/lib/qr-performance';

interface TipProps {
  active?: boolean;
  payload?: Array<{ payload?: VolumePoint }>;
  isTr: boolean;
}

function TrendTooltip({ active, payload, isTr }: TipProps) {
  const p = active ? payload?.find((x) => x.payload)?.payload : undefined;
  if (!p || p.avgRating === null) return null;
  return (
    <div className="pn-chart-tip">
      <div className="text-[16px] font-medium">{formatQrRating(p.avgRating, isTr ? 'tr' : 'en')}</div>
      <div className="mt-0.5">{p.longLabel}</div>
      <div className="pn-chart-tip-muted">
        {p.total.toLocaleString(isTr ? 'tr-TR' : 'en-US')} {isTr ? 'puan' : p.total === 1 ? 'rating' : 'ratings'}
      </div>
    </div>
  );
}

/** Round axis that keeps the whole line and the target in view. */
function ratingAxis(values: number[]): { min: number; ticks: number[] } {
  const low = Math.min(...values);
  const min = low >= 4.1 ? 4 : low >= 3.6 ? 3.5 : low >= 3.1 ? 3 : low >= 2.1 ? 2 : 1;
  const step = min >= 3.5 ? 0.5 : 1;
  const ticks: number[] = [];
  for (let t = min; t <= 5; t += step) ticks.push(t);
  return { min, ticks };
}

export default function RatingTrendCanvas({
  width,
  height,
  points,
  target,
  isTr,
}: {
  width: number;
  height: number;
  points: VolumePoint[];
  target: number;
  isTr: boolean;
}) {
  const locale = isTr ? 'tr' : 'en';
  const rated = points.filter((p) => p.avgRating !== null).map((p) => p.avgRating as number);
  const { min, ticks } = ratingAxis([...rated, target]);
  const tickInterval = points.length <= 7 ? 0 : Math.ceil(points.length / 6) - 1;

  return (
    <LineChart width={width} height={height} data={points} margin={{ top: 10, right: 14, left: -8, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="#F0F0F0" />
      <XAxis
        dataKey="label"
        axisLine={false}
        tickLine={false}
        interval={tickInterval}
        height={28}
        padding={{ left: 14, right: 14 }}
        tick={{ fill: '#9A9A9A', fontSize: 12 }}
      />
      <YAxis
        axisLine={false}
        tickLine={false}
        width={32}
        domain={[min, 5]}
        ticks={ticks}
        tickFormatter={(v: number) => String(v).replace('.', isTr ? ',' : '.')}
        tick={{ fill: '#9A9A9A', fontSize: 12 }}
      />
      <Tooltip
        cursor={{ stroke: '#C4C4C8', strokeWidth: 1 }}
        content={({ active, payload }) => (
          <TrendTooltip active={active} payload={payload as unknown as TipProps['payload']} isTr={isTr} />
        )}
      />
      <ReferenceLine
        y={target}
        stroke="#737373"
        strokeWidth={1.5}
        strokeDasharray="6 4"
        label={{
          value: `${isTr ? 'Hedef' : 'Target'} ${formatQrRating(target, locale)}`,
          position: 'insideBottomRight',
          fill: '#525252',
          fontSize: 12,
          offset: 6,
        }}
      />
      <Line
        type="linear"
        dataKey="avgRating"
        connectNulls
        stroke="#111110"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        dot={{ r: 4, fill: '#111110', stroke: '#FFFFFF', strokeWidth: 2 }}
        activeDot={{ r: 6, fill: '#C6F24E', stroke: '#111110', strokeWidth: 2 }}
        isAnimationActive={false}
      />
    </LineChart>
  );
}
