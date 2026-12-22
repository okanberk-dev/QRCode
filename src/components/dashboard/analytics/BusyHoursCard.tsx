'use client';

import { useState } from 'react';
import { busyLevel, hourBlocks, type BusyHours } from '@/lib/busy-hours';

/**
 * "Yoğun saatler": when ratings come in. One card instead of three charts of
 * the same data: the grid (day × hour), the total of each hour as columns on
 * top of it and the total of each day at the end of its row.
 *
 * The line under the title always spells out one cell in words: the busiest
 * one, or the one being pointed at or tapped. So nothing is hidden behind a
 * tooltip and a phone reads it like a desktop. Phones turn the grid: a day is
 * a column and a row is two hours, so a cell is big enough to tap.
 */

/** One hue, light to dark (checked: evenly darker, no hue jump). 0 = none. */
const SHADES = ['#F3F3F3', '#E3F4A6', '#B4DC3C', '#76981D', '#2F3F0A'] as const;
/** An empty cell on the grey phone card. */
const EMPTY_ON_GREY = '#EAEAEA';

const DAYS = {
  tr: {
    short: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'],
    long: ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'],
  },
  en: {
    short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    long: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  },
} as const;

const pad = (h: number) => String(h).padStart(2, '0');

interface Pointed {
  day?: number;
  from?: number;
  to?: number;
}

export function BusyHoursCard({ busy, isTr = true, className = '' }: { busy: BusyHours; isTr?: boolean; className?: string }) {
  const [pointed, setPointed] = useState<Pointed | null>(null);
  const days = DAYS[isTr ? 'tr' : 'en'];
  const fmt = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const count = (n: number) => `${fmt(n)} ${isTr ? 'puan' : n === 1 ? 'rating' : 'ratings'}`;
  const span = (from: number, to: number) => `${pad(from)}:00–${pad((to + 1) % 24)}:00`;

  const describe = (p: Pointed): string => {
    const hours = p.from !== undefined ? { from: p.from, to: p.to ?? p.from } : null;
    const inHours = (day: number) =>
      hours ? busy.matrix[day].slice(hours.from, hours.to + 1).reduce((a, b) => a + b, 0) : busy.dayTotals[day];
    if (p.day !== undefined) {
      return `${days.long[p.day]}${hours ? ` ${span(hours.from, hours.to)}` : ''}, ${count(inHours(p.day))}`;
    }
    if (!hours) return '';
    const total = busy.hourTotals.slice(hours.from, hours.to + 1).reduce((a, b) => a + b, 0);
    return `${isTr ? 'Her gün' : 'Every day'} ${span(hours.from, hours.to)}, ${count(total)}`;
  };

  const readout = pointed
    ? describe(pointed)
    : busy.peak
      ? `${isTr ? 'En yoğun' : 'Busiest'}: ${describe({ day: busy.peak.day, from: busy.peak.hour })}`
      : '';

  /** Reads the cell under the pointer; every reachable cell carries its place. */
  const point = (target: EventTarget | null) => {
    const el = target instanceof Element ? target.closest<HTMLElement>('[data-busy]') : null;
    if (!el) return;
    const n = (v: string | undefined) => (v === undefined ? undefined : Number(v));
    setPointed({ day: n(el.dataset.day), from: n(el.dataset.from), to: n(el.dataset.to) });
  };
  const handlers = {
    onPointerOver: (e: React.PointerEvent) => e.pointerType === 'mouse' && point(e.target),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && setPointed(null),
    onClick: (e: React.MouseEvent) => point(e.target),
  };
  const isPointed = (day: number | undefined, from: number | undefined) =>
    pointed !== null && pointed.day === day && pointed.from === from;
  const ring = 'outline outline-2 -outline-offset-1 outline-pn-ink';

  const hours = Array.from({ length: busy.toHour - busy.fromHour + 1 }, (_, i) => busy.fromHour + i);
  const maxHour = Math.max(1, ...busy.hourTotals);
  const maxDay = Math.max(1, ...busy.dayTotals);
  const maxCell = busy.peak?.count ?? 0;
  const blocks = hourBlocks(busy);
  const maxBlock = Math.max(0, ...blocks.flatMap((b) => b.counts));
  const caption = isTr ? 'Haftanın günü ve saate göre puan sayısı' : 'Ratings by weekday and hour';

  const legend = (max: number, cls: string, empty: string = SHADES[0]) => (
    <div className={`items-center gap-1.5 text-[12px] text-[#737373] ${cls}`} aria-hidden="true">
      <span>0</span>
      <span className="flex gap-[3px]">
        {SHADES.map((c, i) => (
          <span key={c} className="h-3 w-3 rounded-[4px]" style={{ background: i === 0 ? empty : c }} />
        ))}
      </span>
      <span>{count(max)}</span>
    </div>
  );

  return (
    <section className={`bz-card min-w-0 p-5 sm:p-6 ${className}`} aria-labelledby="busy-hours">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id="busy-hours" className="pn-card-title text-pn-ink">
            {isTr ? 'Yoğun saatler' : 'Busy hours'}
          </h2>
          {busy.total > 0 && (
            <p className="mt-1 min-h-[20px] text-[14px] text-[#525252]" aria-live="off">
              {readout}
            </p>
          )}
        </div>
        {busy.total > 0 && (
          <>
            {legend(maxCell, 'hidden pt-1.5 sm:flex')}
            {legend(maxBlock, 'flex sm:hidden', EMPTY_ON_GREY)}
          </>
        )}
      </header>

      {busy.total === 0 ? (
        <p className="mt-3 text-[14px] leading-[1.55] text-[#737373]">
          {isTr
            ? 'Bu dönemde puan yok. Puanlar geldikçe hangi gün ve saatlerin yoğun olduğu burada görünür.'
            : 'No ratings in this period. As they come in, this card shows your busiest days and hours.'}
        </p>
      ) : (
        <>
          {/* sm+: a row per day, a column per hour. */}
          <table
            {...handlers}
            className="mt-4 hidden w-full table-fixed border-separate border-spacing-[3px] text-[12px] text-[#737373] sm:table"
          >
            <caption className="sr-only">{caption}</caption>
            <colgroup>
              <col className="w-[42px]" />
              {hours.map((h) => (
                <col key={h} />
              ))}
              <col className="w-[92px] lg:w-[132px]" />
            </colgroup>
            <thead>
              <tr aria-hidden="true">
                <td />
                {hours.map((h) => (
                  <td
                    key={h}
                    data-busy=""
                    data-from={h}
                    className="h-[52px] cursor-default p-0 align-bottom"
                  >
                    <span
                      className={`mx-auto block w-full max-w-[14px] rounded-t-[4px] ${
                        busy.hourTotals[h] > 0 ? 'bg-pn-ink' : 'bg-pn-line'
                      }`}
                      style={{ height: busy.hourTotals[h] > 0 ? Math.max(3, Math.round((busy.hourTotals[h] / maxHour) * 48)) : 1 }}
                    />
                  </td>
                ))}
                <td />
              </tr>
              <tr>
                <td />
                {hours.map((h, i) => (
                  <th key={h} scope="col" className="pb-1.5 pt-0.5 text-center font-normal">
                    <span className={i % 2 === 1 ? 'max-lg:invisible' : ''}>{pad(h)}</span>
                    <span className="sr-only">:00</span>
                  </th>
                ))}
                <th scope="col">
                  <span className="sr-only">{isTr ? 'Toplam' : 'Total'}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {busy.matrix.map((row, d) => (
                <tr key={days.long[d]}>
                  <th scope="row" className="text-left text-[13px] font-normal text-[#525252]">
                    <span aria-hidden="true">{days.short[d]}</span>
                    <span className="sr-only">{days.long[d]}</span>
                  </th>
                  {hours.map((h) => (
                    <td
                      key={h}
                      data-busy=""
                      data-day={d}
                      data-from={h}
                      className={`h-7 cursor-default rounded-[6px] p-0 ${isPointed(d, h) ? ring : ''}`}
                      style={{ background: SHADES[busyLevel(row[h], maxCell)] }}
                    >
                      <span className="sr-only">{row[h]}</span>
                    </td>
                  ))}
                  <td data-busy="" data-day={d} className="cursor-default p-0 pl-4">
                    <span className="flex items-center gap-2.5">
                      <span className="pn-share min-w-0 flex-1" aria-hidden="true">
                        <span style={{ width: `${(busy.dayTotals[d] / maxDay) * 100}%` }} />
                      </span>
                      <span className="w-[30px] shrink-0 text-right text-[13px] font-medium text-pn-ink">
                        {fmt(busy.dayTotals[d])}
                      </span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phones: a column per day, a row per two hours. */}
          <table
            {...handlers}
            className="mt-4 w-full table-fixed border-separate border-spacing-[3px] text-[12px] text-[#737373] sm:hidden"
          >
            <caption className="sr-only">{caption}</caption>
            <colgroup>
              <col className="w-[46px]" />
              {days.short.map((d) => (
                <col key={d} />
              ))}
            </colgroup>
            <thead>
              <tr>
                <td />
                {days.short.map((d, i) => (
                  <th key={d} scope="col" className="pb-1 text-center text-[13px] font-normal text-[#525252]">
                    <span aria-hidden="true">{d}</span>
                    <span className="sr-only">{days.long[i]}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {blocks.map((b) => (
                <tr key={b.from}>
                  <th scope="row" className="whitespace-nowrap text-left font-normal">
                    {pad(b.from)}–{pad((b.to + 1) % 24)}
                  </th>
                  {b.counts.map((n, d) => (
                    <td
                      key={days.long[d]}
                      data-busy=""
                      data-day={d}
                      data-from={b.from}
                      data-to={b.to}
                      className={`h-8 rounded-[8px] p-0 ${isPointed(d, b.from) ? ring : ''}`}
                      style={{ background: n === 0 ? EMPTY_ON_GREY : SHADES[busyLevel(n, maxBlock)] }}
                    >
                      <span className="sr-only">{n}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="pt-1.5 text-left font-normal">
                  {isTr ? 'Toplam' : 'Total'}
                </th>
                {busy.dayTotals.map((n, d) => (
                  <td key={days.long[d]} data-busy="" data-day={d} className="p-0 pt-1.5 text-center text-[13px] font-medium text-pn-ink">
                    {fmt(n)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </>
      )}
    </section>
  );
}

export default BusyHoursCard;
