/**
 * When ratings come in, by weekday and hour in the business's time zone
 * (CLAUDE.md §46). One count feeds the whole "Yoğun saatler" card: the grid,
 * the total of each day and the total of each hour. Pure, tested in
 * tests/busy-hours.test.ts.
 */

const WEEKDAY: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** Weekday (Monday = 0) and hour (0–23) of an instant in the time zone. */
export function zonedDayHour(timeZone: string): (at: Date) => { day: number; hour: number } {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
  return (at) => {
    let day = 0;
    let hour = 0;
    for (const part of fmt.formatToParts(at)) {
      if (part.type === 'weekday') day = WEEKDAY[part.value] ?? 0;
      else if (part.type === 'hour') hour = Number(part.value) % 24;
    }
    return { day, hour };
  };
}

export interface BusyHours {
  /** `matrix[day][hour]`, Monday first. */
  matrix: number[][];
  dayTotals: number[];
  hourTotals: number[];
  total: number;
  /** Fullest single hour. */
  peak: { day: number; hour: number; count: number } | null;
  /** First and last hour worth drawing. */
  fromHour: number;
  toHour: number;
}

/** Hours drawn at least, so two busy hours do not become two huge columns. */
const MIN_HOURS = 12;

function drawnHours(hourTotals: number[]): { fromHour: number; toHour: number } {
  const first = hourTotals.findIndex((n) => n > 0);
  if (first < 0) return { fromHour: 8, toHour: 8 + MIN_HOURS - 1 };
  let from = first;
  let to = 23 - [...hourTotals].reverse().findIndex((n) => n > 0);
  // Widen on both sides in turn until the minimum is reached.
  while (to - from + 1 < MIN_HOURS) {
    if (from > 0) from -= 1;
    if (to - from + 1 < MIN_HOURS && to < 23) to += 1;
  }
  return { fromHour: from, toHour: to };
}

export function buildBusyHours(dates: Date[], timeZone: string): BusyHours {
  const at = zonedDayHour(timeZone);
  const matrix = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const date of dates) {
    const { day, hour } = at(date);
    matrix[day][hour] += 1;
  }
  const dayTotals = matrix.map((hours) => hours.reduce((a, b) => a + b, 0));
  const hourTotals = Array.from({ length: 24 }, (_, h) => matrix.reduce((sum, hours) => sum + hours[h], 0));
  let peak: BusyHours['peak'] = null;
  matrix.forEach((hours, day) =>
    hours.forEach((count, hour) => {
      if (count > (peak?.count ?? 0)) peak = { day, hour, count };
    }),
  );
  return { matrix, dayTotals, hourTotals, total: dates.length, peak, ...drawnHours(hourTotals) };
}

/** 0 = none, 1–4 = quarter of the fullest hour. */
export function busyLevel(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) as 1 | 2 | 3 | 4;
}

export interface HourBlock {
  from: number;
  /** Last hour of the block, included. */
  to: number;
  counts: number[];
}

/** Rows of `size` hours for the phone view, where a day is a column. */
export function hourBlocks(busy: BusyHours, size = 2): HourBlock[] {
  const start = busy.fromHour - (busy.fromHour % size);
  const blocks: HourBlock[] = [];
  for (let from = start; from <= busy.toHour; from += size) {
    const to = Math.min(23, from + size - 1);
    blocks.push({
      from,
      to,
      counts: busy.matrix.map((hours) => hours.slice(from, to + 1).reduce((a, b) => a + b, 0)),
    });
  }
  return blocks;
}
