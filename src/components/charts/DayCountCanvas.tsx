'use client';

/**
 * One count per day as thin round bars, with a second number in the tooltip.
 * The recharts body is loaded on demand by its caller (next/dynamic), like
 * VolumeChartCanvas, and looks the same: hairline grid, 12px grey labels, the
 * day under the pointer in colour, a black tooltip (DASHBOARD_DESIGN.md §5.9).
 */
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';

export interface DayCount {
  /** Axis label ("22 Ara"). */
  label: string;
  /** Tooltip title ("22 Aralık Salı"). */
  longLabel: string;
  value: number;
  extra?: number;
}

const INK = '#111110';
const FADED = '#C4C4C8';

export default function DayCountCanvas({
  width,
  height,
  points,
  valueLabel,
  extraLabel,
}: {
  width: number;
  height: number;
  points: DayCount[];
  valueLabel: string;
  extraLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const tickInterval = points.length <= 10 ? 0 : Math.ceil(points.length / (width < 420 ? 4 : 7)) - 1;
  const maxBar = points.length <= 10 ? 28 : 14;
  const barSize = Math.max(3, Math.min(maxBar, Math.floor((width - 40) / Math.max(points.length, 1)) - 4));

  return (
    <BarChart
      width={width}
      height={height}
      data={points}
      margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
      barCategoryGap={1}
      onMouseMove={(state: { activeTooltipIndex?: unknown } | null) => {
        const raw = state?.activeTooltipIndex;
        const i = Number(raw);
        setHover(raw !== null && raw !== undefined && Number.isFinite(i) ? i : null);
      }}
      onMouseLeave={() => setHover(null)}
    >
      <CartesianGrid vertical={false} stroke="#F0F0F0" />
      <XAxis
        dataKey="label"
        axisLine={false}
        tickLine={false}
        interval={tickInterval}
        height={28}
        tick={{ fill: '#737373', fontSize: 12 }}
      />
      <YAxis axisLine={false} tickLine={false} allowDecimals={false} width={32} tick={{ fill: '#737373', fontSize: 12 }} />
      <Tooltip
        cursor={false}
        content={({ active, payload }) => {
          const p = active ? (payload?.[0]?.payload as DayCount | undefined) : undefined;
          if (!p) return null;
          return (
            <div className="pn-chart-tip">
              <div className="font-medium">{p.longLabel}</div>
              <div className="mt-1.5 grid min-w-[150px] gap-1">
                <div className="flex justify-between gap-4">
                  <span className="pn-chart-tip-muted">{valueLabel}</span>
                  <span className="font-medium tabular-nums">{p.value}</span>
                </div>
                {extraLabel && p.extra !== undefined && (
                  <div className="flex justify-between gap-4">
                    <span className="pn-chart-tip-muted">{extraLabel}</span>
                    <span className="tabular-nums">{p.extra}</span>
                  </div>
                )}
              </div>
            </div>
          );
        }}
      />
      <Bar dataKey="value" barSize={barSize} radius={[999, 999, 999, 999]} isAnimationActive={false}>
        {points.map((p, i) => (
          <Cell key={p.longLabel} fill={hover === null || i === hover ? INK : FADED} />
        ))}
      </Bar>
    </BarChart>
  );
}
