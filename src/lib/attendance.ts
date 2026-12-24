/**
 * Staff attendance rules ("Mesai takibi", CLAUDE.md §68). Pure and
 * client-safe — no Prisma, no Node APIs — so the door page, the panel, the
 * weekly mail, the download and the tests share one definition of a working
 * day, of "late" and of a forgotten check-out.
 *
 * One record is one stay: the scan on the way in, the scan on the way out.
 * Several stays on a day (a break outside) add up; lateness looks at the
 * first scan in only. What was planned for a day comes from the hours in
 * force on THAT day: changing the hours never rewrites past weeks.
 */
import { dayKeyInZone, perTimeZone, shiftDayKey, zonedDayStart } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export const ATTENDANCE_LIMITS = {
  nameMax: 60,
  titleMax: 40,
  noteMax: 200,
  staffMax: 300,
  bulkMax: 50,
  codeMin: 4,
  codeMax: 6,
  graceMax: 60,
  radiusMin: 50,
  radiusMax: 1000,
  leaveDaysMax: 60,
  /** Closed days kept in the settings, years of them. */
  holidaysMax: 400,
  historyMax: 60,
  pausesMax: 60,
  /** Ready shifts ("Sabah 08:00 – 16:00") for the plan. */
  shiftTypesMax: 8,
  shiftNameMax: 20,
} as const;

/** The code on the door screen is replaced this often. */
export const SCREEN_CODE_SECONDS = 30;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY_MINUTES = 24 * 60;

/** A scan counts for a shift that starts within this many hours. */
const EARLY_WINDOW_MS = 4 * HOUR;
/** Up to here an open record is simply "inside". */
export const OPEN_NORMAL_MS = 12 * HOUR;
/** From here on nobody is still at work: the check-out was forgotten. */
export const OPEN_FORGOTTEN_MS = 20 * HOUR;
/** Just gone, or back to finish something: up to here it is still the working day that ended. */
const AFTER_WORK_MS = 3 * HOUR;

// ─── hours ────────────────────────────────────────────────────────────────

/** Minutes after midnight. An end at or before the start is on the next day. */
export interface DayHours {
  start: number;
  end: number;
}

/** Seven days, Monday first; null = not a working day. */
export type WeekHours = (DayHours | null)[];

/** Hours that were in force up to and including `until` (a day key). */
export interface HoursVersion {
  until: string;
  hours: WeekHours | null;
}

export interface HoursSource {
  /** Null on a person: the business hours apply. */
  hours: WeekHours | null;
  history: HoursVersion[];
  /**
   * Single days planned otherwise than the week (the shift plan); null = off
   * that day. They come before the person's own hours, never before a closed day.
   */
  days?: ReadonlyMap<string, DayHours | null>;
}

/** The week of the business, and the single days it stays closed. */
export interface BusinessHours extends HoursSource {
  /** Public holidays and the like, as day keys: nobody is expected on them, whatever their own hours say. */
  holidays?: readonly string[];
}

export const DEFAULT_WEEK_HOURS: WeekHours = [
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  null,
];

const isMinute = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < DAY_MINUTES;

/** Stored JSON (`[[540,1080], null, …]`) → hours, or null when it is not a week. */
export function readWeekHours(value: unknown): WeekHours | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  const week: WeekHours = [];
  for (const day of value) {
    if (day === null) {
      week.push(null);
      continue;
    }
    if (!Array.isArray(day) || day.length !== 2 || !isMinute(day[0]) || !isMinute(day[1]) || day[0] === day[1]) return null;
    week.push({ start: day[0], end: day[1] });
  }
  return week;
}

export function weekHoursJson(week: WeekHours): (number[] | null)[] {
  return week.map((day) => (day ? [day.start, day.end] : null));
}

export function sameWeekHours(a: WeekHours | null, b: WeekHours | null): boolean {
  return JSON.stringify(a && weekHoursJson(a)) === JSON.stringify(b && weekHoursJson(b));
}

export function readHoursHistory(value: unknown): HoursVersion[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry): HoursVersion[] => {
      if (!entry || typeof entry !== 'object') return [];
      const { until, hours } = entry as { until?: unknown; hours?: unknown };
      if (typeof until !== 'string' || !isDayKey(until)) return [];
      if (hours === null || hours === undefined) return [{ until, hours: null }];
      const week = readWeekHours(hours);
      return week ? [{ until, hours: week }] : [];
    })
    .sort((a, b) => a.until.localeCompare(b.until));
}

/**
 * The history after the hours change today: what was valid until yesterday is
 * kept once. Several changes on one day leave one entry, and nothing is kept
 * for hours that were never in force on a past day.
 */
export function historyAfterChange(source: HoursSource, today: string, validSince: string): HoursVersion[] {
  const yesterday = shiftDayKey(today, -1);
  if (yesterday < validSince) return source.history;
  if (source.history.some((entry) => entry.until >= yesterday)) return source.history;
  return [...source.history, { until: yesterday, hours: source.hours }].slice(-ATTENDANCE_LIMITS.historyMax);
}

/**
 * The history of a person who comes back after leaving: up to their last day
 * the hours they had, while they were away no working day at all (otherwise
 * every day in between would read "did not come"). `awayUntil` is the last day
 * nothing was expected: today itself when their hours had already begun.
 */
export function historyAfterReturn(source: HoursSource, endedOn: string, awayUntil: string): HoursVersion[] {
  if (endedOn >= awayUntil) return source.history;
  const before = source.history.filter((entry) => entry.until < endedOn);
  const onLastDay = versionOn(source, endedOn);
  const away: WeekHours = Array.from({ length: 7 }, () => null);
  return [...before, { until: endedOn, hours: onLastDay }, { until: awayUntil, hours: away }].slice(-ATTENDANCE_LIMITS.historyMax);
}

function versionOn(source: HoursSource, day: string): WeekHours | null {
  const past = source.history.find((entry) => day <= entry.until);
  return past ? past.hours : source.hours;
}

/** Monday = 0 … Sunday = 6. */
export function weekdayOf(day: string): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

function weekdayHours(day: string, person: HoursSource | null, business: HoursSource): DayHours | null {
  const single = person?.days?.get(day);
  if (single !== undefined) return single;
  const week = (person && versionOn(person, day)) ?? versionOn(business, day);
  return week ? week[weekdayOf(day)] : null;
}

/** The hours planned for a person on a day; null = not a working day. */
export function hoursOn(day: string, person: HoursSource | null, business: BusinessHours): DayHours | null {
  return business.holidays?.includes(day) ? null : weekdayHours(day, person, business);
}

/** The same without the shift plan: what a day goes back to. */
export function usualHoursOn(day: string, person: HoursSource, business: BusinessHours): DayHours | null {
  return hoursOn(day, { hours: person.hours, history: person.history }, business);
}

/** One stored day of the shift plan; both ends null = off. Anything else is not a plan. */
export function readDayPlan(start: number | null, end: number | null): DayHours | null | undefined {
  if (start === null && end === null) return null;
  return isMinute(start) && isMinute(end) && start !== end ? { start, end } : undefined;
}

/** A ready shift the owner taps into the plan. */
export interface ShiftType extends DayHours {
  name: string;
}

/** Stored JSON (`[{ name, start, end }]`) → ready shifts. */
export function readShiftTypes(value: unknown): ShiftType[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((entry): ShiftType[] => {
      const { name, start, end } = (entry ?? {}) as Record<string, unknown>;
      const text = typeof name === 'string' ? cleanText(name, ATTENDANCE_LIMITS.shiftNameMax) : '';
      return text && isMinute(start) && isMinute(end) && start !== end ? [{ name: text, start, end }] : [];
    })
    .slice(0, ATTENDANCE_LIMITS.shiftTypesMax);
}

export function dayMinutes(hours: DayHours): number {
  return hours.end > hours.start ? hours.end - hours.start : hours.end + DAY_MINUTES - hours.start;
}

export interface Plan {
  start: Date;
  end: Date;
}

function planFrom(midnight: number, hours: DayHours): Plan {
  const start = midnight + hours.start * MINUTE;
  return { start: new Date(start), end: new Date(start + dayMinutes(hours) * MINUTE) };
}

export function planOn(day: string, hours: DayHours, timeZone: string): Plan {
  return planFrom(zonedDayStart(day, timeZone).getTime(), hours);
}

/** When the planned hours of a day are over; null = not a working day. */
export function planEndOn(day: string, person: HoursSource | null, business: BusinessHours, timeZone: string = resolveDisplayTimeZone()): Date | null {
  const hours = hoursOn(day, person, business);
  return hours ? planOn(day, hours, timeZone).end : null;
}

/** The last stay that was scanned out. */
export interface LastStay {
  day: string;
  outAt: Date;
}

/**
 * The working day a scan belongs to. A night shift that began yesterday still
 * owns a scan after midnight; coming in a little early for tomorrow's 00:30
 * shift belongs to tomorrow. Without a matching plan it is the working day the
 * person has just left (out at 01:12 after a 16:00 – 01:00 shift, back in to
 * finish something), and otherwise the calendar day.
 */
export function dayForScan(at: Date, plannedOn: (day: string) => DayHours | null, timeZone: string, last: LastStay | null = null): string {
  const today = dayKeyInZone(at, timeZone);
  let best: { day: string; distance: number } | null = null;
  for (const offset of [-1, 0, 1]) {
    const day = shiftDayKey(today, offset);
    const hours = plannedOn(day);
    if (!hours) continue;
    const plan = planOn(day, hours, timeZone);
    if (at.getTime() < plan.start.getTime() - EARLY_WINDOW_MS || at >= plan.end) continue;
    const distance = Math.abs(at.getTime() - plan.start.getTime());
    if (!best || distance < best.distance) best = { day, distance };
  }
  if (best) return best.day;
  return last && at.getTime() - last.outAt.getTime() < AFTER_WORK_MS ? last.day : today;
}

// ─── closed days ──────────────────────────────────────────────────────────

/** Stored JSON (`["2027-01-01"]`) → day keys in order. */
export function readHolidays(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter(isDayKey))].sort() : [];
}

/** The closed days after some were added or taken back; the oldest ones go when the list is full. */
export function holidaysAfter(holidays: readonly string[], days: readonly string[], closed: boolean): string[] {
  const rest = holidays.filter((day) => !days.includes(day));
  return closed ? readHolidays([...rest, ...days]).slice(-ATTENDANCE_LIMITS.holidaysMax) : rest;
}

/** Days that follow each other as one range: a holiday of four days is one line. */
export function dayRanges(days: readonly string[]): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = [];
  for (const day of days) {
    const last = ranges.at(-1);
    if (last && shiftDayKey(last.to, 1) === day) last.to = day;
    else ranges.push({ from: day, to: day });
  }
  return ranges;
}

// ─── times without scans ──────────────────────────────────────────────────

/**
 * A time the door took no scans: the owner had stopped them, the module was
 * off or the business was paused. Nothing is expected of anyone whose shift
 * began in it, or every day in between would read "did not come".
 */
export interface DoorPause {
  from: Date;
  /** Null while it lasts. */
  to: Date | null;
}

/** Stored JSON (`[{ from, to }]`, ISO times) → pauses, oldest first. */
export function readPauses(value: unknown): DoorPause[] {
  if (!Array.isArray(value)) return [];
  const moment = (text: unknown) => (typeof text === 'string' && !Number.isNaN(Date.parse(text)) ? new Date(text) : null);
  return value
    .flatMap((entry): DoorPause[] => {
      const { from, to } = (entry ?? {}) as { from?: unknown; to?: unknown };
      const start = moment(from);
      const end = moment(to);
      if (!start || (to !== null && !end)) return [];
      return [{ from: start, to: end }];
    })
    .sort((a, b) => a.from.getTime() - b.from.getTime());
}

export function pausesJson(pauses: readonly DoorPause[]): { from: string; to: string | null }[] {
  return pauses.map(({ from, to }) => ({ from: from.toISOString(), to: to?.toISOString() ?? null }));
}

/** The pauses after the door opened or closed; the same list when nothing changed. */
export function pausesAfter(pauses: DoorPause[], open: boolean, now: Date): DoorPause[] {
  const last = pauses.at(-1);
  const running = last !== undefined && last.to === null;
  if (open && running) return [...pauses.slice(0, -1), { from: last.from, to: now }];
  if (!open && !running) return [...pauses, { from: now, to: null }].slice(-ATTENDANCE_LIMITS.pausesMax);
  return pauses;
}

const closedAt = (at: Date, pauses: readonly DoorPause[], now: Date): boolean =>
  pauses.some(({ from, to }) => at >= from && (to === null ? at <= now : at < to));

// ─── clock text ───────────────────────────────────────────────────────────

/** 545 → "09:05" (minutes past midnight wrap to the next day). */
export function clockText(minutes: number): string {
  const m = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** A moment as "09:05" in the business's time zone, the same in both languages. */
export function clockAt(at: Date, timeZone: string = resolveDisplayTimeZone()): string {
  return clockFormat(timeZone).format(at);
}

const clockFormat = perTimeZone((timeZone) => new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));

/** "09:00 – 18:00". */
export function hoursText(hours: DayHours): string {
  return `${clockText(hours.start)} – ${clockText(hours.end)}`;
}

/** "9:05", "09.05", "0905" → 545; null when it is not a time. */
export function parseClock(value: string): number | null {
  const m = /^\s*(\d{1,2})[:.\s]?(\d{2})\s*$/.exec(value);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

/** 490 → "8 sa 10 dk" / "8h 10m". */
export function durationText(minutes: number, locale: 'tr' | 'en'): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  const [hu, mu] = locale === 'tr' ? [' sa', ' dk'] : ['h', 'm'];
  if (h === 0) return `${m}${mu}`;
  return m === 0 ? `${h}${hu}` : `${h}${hu} ${m}${mu}`;
}

// ─── days and weeks ───────────────────────────────────────────────────────

export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** The Monday of the week a day is in. */
export function weekStartOf(day: string): string {
  return shiftDayKey(day, -weekdayOf(day));
}

export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to && days.length < 400; day = shiftDayKey(day, 1)) days.push(day);
  return days;
}

export type ReportPeriod = 'week' | 'month';

/** First and last day of the week / month a day is in. */
export function periodRange(period: ReportPeriod, day: string): { from: string; to: string } {
  if (period === 'week') {
    const from = weekStartOf(day);
    return { from, to: shiftDayKey(from, 6) };
  }
  const from = `${day.slice(0, 7)}-01`;
  const next = new Date(`${from}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from, to: shiftDayKey(next.toISOString().slice(0, 10), -1) };
}

// ─── overtime ─────────────────────────────────────────────────────────────

/** Time over the weekly limit. The number for the owner, not a payroll. */
export interface OvertimeRule {
  /** Hours of a week that are not overtime; 0 = nothing is counted. */
  weekHours: number;
  /** Take the legal break off days without one in the records (see breakMinutes). */
  breaks: boolean;
}

export const OVERTIME_HOURS = [0, 30, 35, 40, 45, 48] as const;
export const DEFAULT_OVERTIME: OvertimeRule = { weekHours: 45, breaks: true };

/** Law 4857, art. 68: a quarter of an hour up to 4 hours, half an hour up to 7.5, then one hour. */
export function breakMinutes(minutes: number): number {
  if (minutes <= 0) return 0;
  if (minutes <= 4 * 60) return 15;
  return minutes <= 7.5 * 60 ? 30 : 60;
}

/** Working time of a day: `minutes` inside, `outside` of them already spent on a break that was scanned. */
export function workMinutes(minutes: number, outside: number, rule: OvertimeRule): number {
  return rule.breaks ? minutes - Math.max(0, breakMinutes(minutes) - outside) : minutes;
}

export function overtimeMinutes(weekMinutes: number, rule: OvertimeRule): number {
  return rule.weekHours > 0 ? Math.max(0, weekMinutes - rule.weekHours * 60) : 0;
}

// ─── the report ───────────────────────────────────────────────────────────

/**
 * What a record carries besides its times:
 * - `new_phone`     the person had always used another phone before;
 * - `unclear_place` the position check was on but the phone could not say
 *                   where it is precisely enough;
 * - `no_out`        the person came in again without scanning out first.
 */
export const SHIFT_FLAGS = ['new_phone', 'unclear_place', 'no_out'] as const;
export type ShiftFlag = (typeof SHIFT_FLAGS)[number];

export function readShiftFlags(value: readonly string[] | null | undefined): ShiftFlag[] {
  return SHIFT_FLAGS.filter((flag) => value?.includes(flag));
}

export type LeaveKind = 'leave' | 'sick';

export interface ReportStaff {
  id: string;
  /** Nothing is expected before this day. */
  startedOn: string;
  /** Nothing is expected after this day (person archived). */
  endedOn: string | null;
  hours: HoursSource;
  /**
   * When they were put on the list. Hours that had already begun by then are
   * not held against them on that day: nobody is late for a door code that
   * was printed an hour ago.
   */
  addedAt?: Date;
}

export interface ReportShift {
  id: string;
  staffId: string;
  day: string;
  inAt: Date;
  outAt: Date | null;
  flags?: readonly string[];
}

export interface ReportLeave {
  staffId: string;
  day: string;
  kind: LeaveKind;
}

export type DayState =
  /** In and out are both there. */
  | 'done'
  /** At work now. */
  | 'inside'
  /** Came in, the way out was never scanned. */
  | 'missing_out'
  /** Planned, not due yet. */
  | 'waiting'
  /** Planned to be here, not here yet. */
  | 'late'
  /** The planned day is over, nobody came. */
  | 'absent'
  | 'leave'
  /** Not a working day. */
  | 'off';

export interface DayCell<S extends ReportShift = ReportShift> {
  day: string;
  state: DayState;
  plan: Plan | null;
  firstIn: Date | null;
  /** The last scan out; null while the last record is open. */
  lastOut: Date | null;
  /** Time spent inside, from closed records (and the running one when inside). */
  minutes: number;
  /** Minutes after the planned start, only when past the tolerance. */
  late: number;
  /** Minutes before the planned end, past the tolerance and once the planned end is over (until then it is a break). */
  early: number;
  leave: LeaveKind | null;
  /** Worked on a day that was not planned. */
  extra: boolean;
  /** Put on the list after the planned hours had begun, that day or later: nobody could scan for them yet. */
  joined: boolean;
  /** The door took no scans when the shift began (see DoorPause): nothing is held against anyone. */
  paused: boolean;
  /** The business is closed for everyone (see BusinessHours); whoever came anyway has their time, and no lateness. */
  holiday: boolean;
  shifts: S[];
}

export interface StaffTotals {
  minutes: number;
  plannedMinutes: number;
  workedDays: number;
  lateCount: number;
  lateMinutes: number;
  earlyCount: number;
  earlyMinutes: number;
  absentCount: number;
  missingOutCount: number;
  /** Days off and sick days together. */
  leaveCount: number;
  /** The sick days among them: payroll treats those differently. */
  sickCount: number;
  /** Over the weekly limit, for the weeks that end in the period. */
  overtimeMinutes: number;
}

export interface StaffReport<S extends ReportShift = ReportShift> {
  staffId: string;
  days: DayCell<S>[];
  totals: StaffTotals;
}

export interface ReportInput<S extends ReportShift = ReportShift> {
  staff: readonly ReportStaff[];
  business: BusinessHours;
  graceMinutes: number;
  shifts: readonly S[];
  leaves: readonly ReportLeave[];
  pauses?: readonly DoorPause[];
  /** With it, `shifts` begin on the Monday of the week `from` is in (see overtimeFrom). */
  overtime?: OvertimeRule;
  from: string;
  to: string;
  now: Date;
  timeZone?: string;
}

/** An open record nobody can still be at work for: too old, or followed by a new way in. */
export function isForgotten(shift: Pick<ReportShift, 'inAt' | 'outAt' | 'flags'>, now: Date): boolean {
  if (shift.outAt !== null) return false;
  return (shift.flags?.includes('no_out') ?? false) || now.getTime() - shift.inAt.getTime() >= OPEN_FORGOTTEN_MS;
}

/** Minutes between two clock times as they are shown (08:55 – 18:02 is 547), whatever the seconds were. */
const wholeMinutes = (from: Date, to: Date): number =>
  Math.max(0, Math.floor(to.getTime() / MINUTE) - Math.floor(from.getTime() / MINUTE));

function dayCell<S extends ReportShift>(
  day: string,
  plan: Plan | null,
  shifts: S[],
  leave: LeaveKind | null,
  graceMinutes: number,
  now: Date,
  excused: { joined: boolean; paused: boolean; holiday: boolean },
): DayCell<S> {
  const cell: DayCell<S> = {
    day,
    state: 'off',
    plan,
    firstIn: null,
    lastOut: null,
    minutes: 0,
    late: 0,
    early: 0,
    leave,
    extra: false,
    ...excused,
    shifts,
  };
  const expected = !excused.joined && !excused.paused;
  if (shifts.length === 0) {
    if (leave) cell.state = 'leave';
    else if (plan && expected) {
      if (wholeMinutes(plan.start, now) <= graceMinutes) cell.state = 'waiting';
      else cell.state = now < plan.end ? 'late' : 'absent';
    }
    return cell;
  }

  const ordered = [...shifts].sort((a, b) => a.inAt.getTime() - b.inAt.getTime());
  const last = ordered[ordered.length - 1];
  const inside = last.outAt === null && !isForgotten(last, now);
  const missing = ordered.some((shift, i) => shift.outAt === null && !(i === ordered.length - 1 && inside));
  cell.shifts = ordered;
  cell.firstIn = ordered[0].inAt;
  cell.lastOut = last.outAt;
  cell.state = inside ? 'inside' : missing ? 'missing_out' : 'done';
  cell.extra = !plan;
  for (const shift of ordered) {
    if (shift.outAt) cell.minutes += wholeMinutes(shift.inAt, shift.outAt);
    else if (shift === last && inside) cell.minutes += wholeMinutes(shift.inAt, now);
  }
  // Somebody who came in on a day off cannot be late for it, and nobody for hours the door missed.
  if (plan && !leave && expected) {
    const late = wholeMinutes(plan.start, cell.firstIn);
    if (late > graceMinutes) cell.late = late;
    if (cell.lastOut && now >= plan.end) {
      const early = wholeMinutes(cell.lastOut, plan.end);
      if (early > graceMinutes) cell.early = early;
    }
  }
  return cell;
}

/** The first day whose records the overtime of a period needs: a week belongs to the month its Sunday is in. */
export function overtimeFrom(from: string): string {
  return weekStartOf(from);
}

/** Inside and between the stays of one day. A stay without a way out counts only while the person is in. */
function dayTime(shifts: readonly ReportShift[], now: Date): { minutes: number; outside: number } {
  const ordered = [...shifts].sort((a, b) => a.inAt.getTime() - b.inAt.getTime());
  let minutes = 0;
  let outside = 0;
  ordered.forEach((shift, i) => {
    const end = shift.outAt ?? (i === ordered.length - 1 && !isForgotten(shift, now) ? now : null);
    if (end) minutes += wholeMinutes(shift.inAt, end);
    const next = ordered[i + 1];
    if (shift.outAt && next) outside += wholeMinutes(shift.outAt, next.inAt);
  });
  return { minutes, outside };
}

/** Every person's days between two day keys (both included), in input order. */
export function buildReport<S extends ReportShift>(input: ReportInput<S>): StaffReport<S>[] {
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const today = dayKeyInZone(input.now, timeZone);
  const days = daysBetween(input.from, input.to);
  // One midnight per day for everyone: the time zone maths is the slow part.
  const midnights = new Map(days.map((day) => [day, zonedDayStart(day, timeZone).getTime()]));
  const shiftsBy = new Map<string, S[]>();
  for (const shift of input.shifts) {
    const key = `${shift.staffId}|${shift.day}`;
    shiftsBy.set(key, [...(shiftsBy.get(key) ?? []), shift]);
  }
  const leaveBy = new Map(input.leaves.map((leave) => [`${leave.staffId}|${leave.day}`, leave.kind]));

  const pauses = input.pauses ?? [];
  const holidays = new Set(input.business.holidays);
  const sundays = input.overtime ? days.filter((day) => weekdayOf(day) === 6) : [];
  return input.staff.map((person) => {
    const { addedAt } = person;
    const addedOn = addedAt && dayKeyInZone(addedAt, timeZone);
    const cells = days.map((day) => {
      const key = `${person.id}|${day}`;
      const employed = day >= person.startedOn && (person.endedOn === null || day <= person.endedOn);
      const holiday = employed && holidays.has(day);
      const hours = employed && !holiday ? weekdayHours(day, person.hours, input.business) : null;
      const plan = hours ? planFrom(midnights.get(day)!, hours) : null;
      const shifts = shiftsBy.get(key) ?? [];
      return dayCell(
        day,
        plan,
        shifts,
        // Days off marked ahead end with the job.
        employed ? leaveBy.get(key) ?? null : null,
        input.graceMinutes,
        input.now,
        {
          // On that day, or after midnight while the shift of the evening before still ran.
          // A first day further back: the days before count where hours were entered for them.
          joined: plan !== null && addedAt !== undefined && plan.start < addedAt && (addedOn === day || addedAt < plan.end || shifts.length === 0),
          paused: plan !== null && closedAt(plan.start, pauses, input.now),
          holiday,
        },
      );
    });
    const totals: StaffTotals = {
      minutes: 0,
      plannedMinutes: 0,
      workedDays: 0,
      lateCount: 0,
      lateMinutes: 0,
      earlyCount: 0,
      earlyMinutes: 0,
      absentCount: 0,
      missingOutCount: 0,
      leaveCount: 0,
      sickCount: 0,
      overtimeMinutes: 0,
    };
    for (const sunday of sundays) {
      const rule = input.overtime!;
      const week = daysBetween(weekStartOf(sunday), sunday).reduce((sum, day) => {
        const { minutes, outside } = dayTime(shiftsBy.get(`${person.id}|${day}`) ?? [], input.now);
        return sum + workMinutes(minutes, outside, rule);
      }, 0);
      totals.overtimeMinutes += overtimeMinutes(week, rule);
    }
    for (const cell of cells) {
      totals.minutes += cell.minutes;
      if (cell.plan && !cell.joined && !cell.paused && !cell.leave && cell.day <= today) totals.plannedMinutes += wholeMinutes(cell.plan.start, cell.plan.end);
      if (cell.shifts.length > 0) totals.workedDays += 1;
      if (cell.late > 0) {
        totals.lateCount += 1;
        totals.lateMinutes += cell.late;
      }
      if (cell.early > 0) {
        totals.earlyCount += 1;
        totals.earlyMinutes += cell.early;
      }
      if (cell.state === 'absent') totals.absentCount += 1;
      if (cell.state === 'missing_out') totals.missingOutCount += 1;
      // A day off counts where there was work to be off from: a closed Sunday
      // in the middle of a holiday is not a used day.
      if (cell.state === 'leave' && cell.plan) {
        totals.leaveCount += 1;
        if (cell.leave === 'sick') totals.sickCount += 1;
      }
    }
    return { staffId: person.id, days: cells, totals };
  });
}

/** People who came late, most often first, then by minutes. */
export function lateRanking<S extends ReportShift>(reports: readonly StaffReport<S>[]): StaffReport<S>[] {
  return reports
    .filter((report) => report.totals.lateCount > 0)
    .sort((a, b) => b.totals.lateCount - a.totals.lateCount || b.totals.lateMinutes - a.totals.lateMinutes);
}

/** People over the weekly limit, most first. */
export function overtimeRanking<S extends ReportShift>(reports: readonly StaffReport<S>[]): StaffReport<S>[] {
  return reports.filter((report) => report.totals.overtimeMinutes > 0).sort((a, b) => b.totals.overtimeMinutes - a.totals.overtimeMinutes);
}

// ─── the door ─────────────────────────────────────────────────────────────

/** What the door page offers a person right now. */
export type DoorState =
  | { kind: 'out' }
  /** `ask`: open for so long that it may be a forgotten check-out. */
  | { kind: 'in'; since: Date; ask: boolean };

/** `planEnd`: a stay is not too long before the hours planned for that day are over (see planEndOn). */
export function doorState(open: Pick<ReportShift, 'inAt' | 'outAt' | 'flags'> | null, now: Date, planEnd: Date | null = null): DoorState {
  if (!open || open.outAt || isForgotten(open, now)) return { kind: 'out' };
  const long = now.getTime() - open.inAt.getTime() >= OPEN_NORMAL_MS;
  return { kind: 'in', since: open.inAt, ask: long && (planEnd === null || now >= planEnd) };
}

/**
 * One phone, two people, the same day: `staffId|day` → the other people. It
 * can be a couple sharing a phone; the report points it out, the owner decides.
 */
export function sharedPhones(
  shifts: readonly { staffId: string; day: string; inDeviceId: string | null; outDeviceId: string | null }[],
): Map<string, string[]> {
  const people = new Map<string, Set<string>>();
  for (const shift of shifts) {
    for (const device of [shift.inDeviceId, shift.outDeviceId]) {
      if (!device) continue;
      const key = `${device}|${shift.day}`;
      people.set(key, (people.get(key) ?? new Set()).add(shift.staffId));
    }
  }
  const out = new Map<string, string[]>();
  for (const [key, set] of people) {
    if (set.size < 2) continue;
    const day = key.slice(key.lastIndexOf('|') + 1);
    for (const staffId of set) {
      const others = new Set([...(out.get(`${staffId}|${day}`) ?? []), ...set]);
      others.delete(staffId);
      out.set(`${staffId}|${day}`, [...others]);
    }
  }
  return out;
}

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Metres between two points (haversine). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** A phone that is off by more than this cannot prove that it is at the door. */
export const GEO_MAX_ACCURACY_M = 250;
/** The position of the door itself has to be better than that. */
export const PLACE_MAX_ACCURACY_M = 100;

export type GeoVerdict = { ok: true; meters: number } | { ok: false; reason: 'TOO_FAR' | 'UNCLEAR'; meters: number };

/**
 * Is the phone at the business? The phone's own error margin counts in the
 * person's favour, up to 100 m. With "approximate location" a phone only
 * names the district: that proves nothing, wherever its centre falls.
 */
export function checkDistance(phone: GeoPoint & { accuracy: number }, place: GeoPoint, radius: number): GeoVerdict {
  const meters = distanceMeters(phone, place);
  if (phone.accuracy > GEO_MAX_ACCURACY_M) return { ok: false, reason: 'UNCLEAR', meters };
  const margin = Math.min(Math.max(0, phone.accuracy), 100);
  return meters - margin <= radius ? { ok: true, meters } : { ok: false, reason: 'TOO_FAR', meters };
}

// ─── staff list ───────────────────────────────────────────────────────────

export interface StaffLine {
  name: string;
  title: string | null;
}

const cleanText = (value: string, max: number): string =>
  value
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** What somebody typed about a day, on one line; null when nothing is left. */
export function cleanNote(value: string | null): string | null {
  return cleanText(value ?? '', ATTENDANCE_LIMITS.noteMax) || null;
}

export function cleanStaffName(value: string): string {
  return cleanText(value, ATTENDANCE_LIMITS.nameMax);
}

export function cleanStaffTitle(value: string | null | undefined): string | null {
  return cleanText(value ?? '', ATTENDANCE_LIMITS.titleMax) || null;
}

/** "12. ", "- ", "• " or a column of numbers in front of the names. */
const LINE_MARK = /^\s*(?:\d{1,3}(?:[.)]|\s*\t)|[-–*•])\s*/;

/**
 * The phone number in a line, however it is grouped. One with a digit too
 * few or too many is found as well, so the form can say that it is wrong.
 */
function phoneIn(line: string): string | null {
  const found = /\+?\(?\d(?:[ ()./-]{0,3}\d){6,14}/.exec(line)?.[0];
  if (!found) return null;
  // A date or a national id can be as long: a phone number begins with +, 0 or 90, or it is the ten digits from the 5.
  if (/^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/.test(found)) return null;
  return /^(?:\+|\(?0)/.test(found) || /^(?:90)?5\d{9}$/.test(found.replace(/\D/g, '')) ? found : null;
}

/** Copied along from another list; nothing here needs it, so it is not kept. (No lookbehind: tablets with an older Safari read this file too.) */
const NATIONAL_ID = /(^|\D)[1-9]\d{10}(?!\d)/g;

/** An address in a line, also the way mail programs write it: "Ayşe Yılmaz <ayse@example.com>". */
const EMAIL_IN = /[^\s,;<>()"']+@[^\s,;<>()"']+/;

export interface PastedPerson extends StaffLine {
  phone: string | null;
  email: string | null;
}

/**
 * "Ayşe Yılmaz, Garson, 0532 123 45 67" per line → people; an e-mail address
 * is found wherever it stands. Blank lines are skipped, and a line that says
 * the same as an earlier one; two people with one name are two people when
 * their job, phone or address differs. A line with a contact and no name
 * comes back without one, so the form can ask for it. Lists come from
 * everywhere: numbered, with dashes, with columns from a table.
 */
export function parseStaffLines(text: string): PastedPerson[] {
  const seen = new Set<string>();
  const out: PastedPerson[] = [];
  for (const line of text.split(/\r?\n/)) {
    const entry = line.replace(LINE_MARK, '');
    const email = EMAIL_IN.exec(entry)?.[0] ?? null;
    const rest = email ? entry.replace(email, ' ').replace(/[<>()"]/g, ' ') : entry;
    const phone = phoneIn(rest);
    const parts = (phone ? rest.replace(phone, '') : rest).replace(NATIONAL_ID, '$1').split(/[,;\t]|\s[-–]\s/);
    // A table can begin with the contact: the name is in the first column that still says something.
    const first = phone || email ? Math.max(0, parts.findIndex((part) => part.trim())) : 0;
    const name = cleanStaffName(parts[first] ?? '');
    const title = cleanStaffTitle(parts.slice(first + 1).join(' '));
    const key = [name, title ?? '', phone?.replace(/\D/g, '') ?? '', email ?? ''].join('|').toLocaleLowerCase('tr');
    if ((!name && !phone && !email) || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, title, phone, email });
    if (out.length >= ATTENDANCE_LIMITS.bulkMax) break;
  }
  return out;
}

export function isStaffCode(value: unknown): value is string {
  return typeof value === 'string' && new RegExp(`^\\d{${ATTENDANCE_LIMITS.codeMin},${ATTENDANCE_LIMITS.codeMax}}$`).test(value);
}

/** Numbers people try first; never handed out. */
export function isEasyCode(code: string): boolean {
  if (/^(\d)\1+$/.test(code)) return true;
  const digits = [...code].map(Number);
  const step = digits[1] - digits[0];
  return Math.abs(step) === 1 && digits.every((d, i) => i === 0 || d - digits[i - 1] === step);
}

/** A free 4-digit number (5 and 6 digits when a large team used them up). */
export function newStaffCode(taken: ReadonlySet<string>, random: () => number): string {
  for (let length = ATTENDANCE_LIMITS.codeMin; length <= ATTENDANCE_LIMITS.codeMax; length += 1) {
    for (let i = 0; i < 200; i += 1) {
      const code = String(Math.floor(random() * 10 ** length)).padStart(length, '0');
      if (!taken.has(code) && !isEasyCode(code)) return code;
    }
  }
  throw new Error('no free staff number');
}

/** "Ayşe Yılmaz" → "Ayşe Y." (the screen at the door shows no full names). */
export function shortStaffName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(' ')} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('tr')}.`;
}
