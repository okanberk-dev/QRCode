/**
 * Periods of the panel ("Son 30 gün"): whole calendar days in the business's
 * time zone, today included.
 *
 * A rolling 30 × 24 h window cut its first day in half, so the total on a
 * card never matched the daily bars under it, and the same "last 30 days"
 * gave a different number on every page that counted it its own way. Home,
 * analytics, the CSV report, the QR points and the branch pages all use this.
 * Pure, tested in tests/period-window.test.ts.
 */

const DAY_MS = 86_400_000;

export interface PeriodWindow {
  /** First moment of the first day. */
  start: Date;
  /** Now, or the last moment of the last day of a period in the past. */
  end: Date;
  /**
   * As many whole days just before, up to the moment this period starts. The
   * number is the one the calendar shows for the same days (2026-12-28): it
   * used to stop at the current time of day, so an afternoon was missing from
   * it until the evening and it could not be checked against anything.
   */
  prevStart: Date;
  prevEnd: Date;
  /** Calendar days in the period. */
  days: number;
}

/**
 * One formatter per time zone. Making one takes 50 µs, using it less than one:
 * a table with thousands of times would keep the only server process busy for
 * seconds otherwise.
 */
export function perTimeZone(make: (timeZone: string) => Intl.DateTimeFormat): (timeZone: string) => Intl.DateTimeFormat {
  const made = new Map<string, Intl.DateTimeFormat>();
  return (timeZone) => {
    let format = made.get(timeZone);
    if (!format) made.set(timeZone, (format = make(timeZone)));
    return format;
  };
}

const dayFormat = perTimeZone((timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }));
const instantFormat = perTimeZone(
  (timeZone) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
);

/** Calendar day ("2026-12-22") of an instant in the time zone. */
export function dayKeyInZone(at: Date, timeZone: string): string {
  return dayFormat(timeZone).format(at);
}

function zoneOffsetMs(at: Date, timeZone: string): number {
  const parts = instantFormat(timeZone).formatToParts(at);
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const local = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return local - Math.floor(at.getTime() / 1000) * 1000;
}

/** Midnight that opens a calendar day in the time zone. */
export function zonedDayStart(dayKey: string, timeZone: string): Date {
  const utc = Date.parse(`${dayKey}T00:00:00Z`);
  // Second pass: the offset in force at the real instant (clock changes).
  const guess = utc - zoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc - zoneOffsetMs(new Date(guess), timeZone));
}

/** Moves a calendar day by whole days. */
export function shiftDayKey(dayKey: string, days: number): string {
  return new Date(Date.parse(`${dayKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar days from one day to another, both included. */
export function countDays(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS) + 1;
}

/** Last moment of the day before the given one. */
function lastMomentBefore(dayKey: string, timeZone: string): Date {
  return new Date(zonedDayStart(dayKey, timeZone).getTime() - 1);
}

function build(startKey: string, end: Date, days: number, timeZone: string): PeriodWindow {
  return {
    start: zonedDayStart(startKey, timeZone),
    end,
    prevStart: zonedDayStart(shiftDayKey(startKey, -days), timeZone),
    prevEnd: lastMomentBefore(startKey, timeZone),
    days,
  };
}

/** The last `days` calendar days, today included. */
export function lastDaysWindow(days: number, now: Date, timeZone: string): PeriodWindow {
  return build(shiftDayKey(dayKeyInZone(now, timeZone), 1 - days), now, days, timeZone);
}

/** A real calendar day: "2026-02-30" is not one. */
function isDayKey(value: string | null | undefined): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

/** Longest custom period. */
export const MAX_CUSTOM_DAYS = 366;

/** Days of a period picked in the calendar; null when it cannot be used. */
function customDays(startKey: string | null | undefined, endKey: string | null | undefined): number | null {
  if (!isDayKey(startKey) || !isDayKey(endKey) || endKey < startKey) return null;
  const days = countDays(startKey, endKey);
  return days > MAX_CUSTOM_DAYS ? null : days;
}

/**
 * A period picked in the calendar, both days included. Null when a date is
 * missing or not a date, the end is before the start, or it is too long.
 */
export function customWindow(
  startKey: string | null | undefined,
  endKey: string | null | undefined,
  timeZone: string,
): PeriodWindow | null {
  const days = customDays(startKey, endKey);
  if (days === null || !startKey || !endKey) return null;
  return build(startKey, lastMomentBefore(shiftDayKey(endKey, 1), timeZone), days, timeZone);
}

/** This year so far, compared with the same part of last year. */
export function yearToDateWindow(now: Date, timeZone: string): PeriodWindow {
  const today = dayKeyInZone(now, timeZone);
  const year = Number(today.slice(0, 4));
  const firstDay = `${year}-01-01`;
  const prevFirstDay = `${year - 1}-01-01`;
  const days = countDays(firstDay, today);
  return {
    start: zonedDayStart(firstDay, timeZone),
    end: now,
    prevStart: zonedDayStart(prevFirstDay, timeZone),
    // The same number of whole days (a leap day does not shift it).
    prevEnd: lastMomentBefore(shiftDayKey(prevFirstDay, days), timeZone),
    days,
  };
}

/** Period buttons of the analytics page and its CSV (`?range=`). */
export type AnalyticsRange = '7d' | '30d' | '90d' | '1y' | 'custom';
export const ANALYTICS_RANGE_DAYS: Record<Exclude<AnalyticsRange, 'custom'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
};

export interface AnalyticsPeriod extends PeriodWindow {
  range: AnalyticsRange;
}

interface AnalyticsPeriodParams {
  range?: string | null;
  customStart?: string | null;
  customEnd?: string | null;
}

/**
 * The period an address asks for; anything unusable is 30 days. The buttons
 * read this too, so they never name a range the numbers are not about.
 */
export function analyticsRange(params: AnalyticsPeriodParams): AnalyticsRange {
  if (params.range === 'custom') return customDays(params.customStart, params.customEnd) === null ? '30d' : 'custom';
  return params.range && Object.hasOwn(ANALYTICS_RANGE_DAYS, params.range) ? (params.range as AnalyticsRange) : '30d';
}

/** `?range=`, `?customStart=`, `?customEnd=` as a window. */
export function analyticsPeriod(params: AnalyticsPeriodParams, now: Date, timeZone: string): AnalyticsPeriod {
  const range = analyticsRange(params);
  const custom = range === 'custom' ? customWindow(params.customStart, params.customEnd, timeZone) : null;
  if (custom) return { ...custom, range: 'custom' };
  const preset = range === 'custom' ? '30d' : range;
  return { ...lastDaysWindow(ANALYTICS_RANGE_DAYS[preset], now, timeZone), range: preset };
}
