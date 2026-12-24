/**
 * What the staff panel shows a person about themselves (CLAUDE.md §69):
 * today, the plan, the hours of a month. Built on the server from the same
 * report the owner reads, with every time already in the business's time
 * zone. Pure; the words are in the pages' copy file.
 */
import {
  clockAt,
  durationText,
  hoursText,
  type DayCell,
  type DayHours,
  type DoorState,
  type LeaveKind,
  type ReportShift,
  type StaffReport,
} from '@/lib/attendance';
import { dayKeyInZone, shiftDayKey, zonedDayStart } from '@/lib/period-window';
import type { RequestStatus, RequestView } from '@/lib/staff-request-rules';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export type PanelLocale = 'tr' | 'en';

const MINUTE = 60_000;
/** The start is counted down in the last hours before it. */
const SOON_MINUTES = 180;

/** Made once: a month has thirty days with four names each. */
const NAMES = Object.fromEntries(
  (['tr', 'en'] as const).map((locale) => {
    const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === 'tr' ? 'tr-TR' : 'en-GB', { ...options, timeZone: 'UTC' });
    return [locale, { short: say({ weekday: 'short' }), long: say({ weekday: 'long' }), date: say({ day: 'numeric', month: 'long' }) }];
  }),
) as Record<PanelLocale, Record<'short' | 'long' | 'date', Intl.DateTimeFormat>>;

/** A record as the report brings it, with what the staff panel says about it. */
export interface PanelShift extends ReportShift {
  note: string | null;
  editedAt: Date | null;
  inVia: string;
  firstInAt: Date | null;
  firstOutAt: Date | null;
}

const inUtc = (day: string): Date => new Date(`${day}T00:00:00Z`);

export interface DayName {
  day: string;
  /** "Cum", "Cuma", "25", "25 Aralık". */
  short: string;
  long: string;
  number: string;
  date: string;
}

export function dayName(day: string, locale: PanelLocale): DayName {
  const [names, at] = [NAMES[locale], inUtc(day)];
  return { day, short: names.short.format(at), long: names.long.format(at), number: String(Number(day.slice(8))), date: names.date.format(at) };
}

const planText = (plan: { start: Date; end: Date }, timeZone: string): string => `${clockAt(plan.start, timeZone)} – ${clockAt(plan.end, timeZone)}`;

const minutesBetween = (from: Date, to: Date): number => Math.floor(to.getTime() / MINUTE) - Math.floor(from.getTime() / MINUTE);

// ─── today ────────────────────────────────────────────────────────────────

export type TodayKind =
  /** At work. */
  | 'inside'
  /** Still at work by the records, long after the shift ended. */
  | 'ask'
  /** Came and went. */
  | 'done'
  /** The shift is still to come. */
  | 'before'
  /** It has begun, no scan yet. */
  | 'started'
  /** It is over and there is no record of it. */
  | 'missed'
  | 'free'
  | 'leave'
  | 'sick'
  /** The business is closed for everyone. */
  | 'closed';

/** The day as a line: what was planned, what was worked, where now is. Percent of its width. */
export interface DayLine {
  from: string;
  to: string;
  plan: { left: number; width: number } | null;
  worked: { left: number; width: number; open: boolean }[];
  now: number | null;
}

export interface NextShift extends DayName {
  hours: string;
  /** 1 = tomorrow. */
  daysAway: number;
}

export interface TodayView {
  day: DayName;
  kind: TodayKind;
  /** "09:00 – 18:00". */
  plan: string | null;
  planEnd: string | null;
  /** "08:57": the open stay, or the first scan of a finished day. */
  since: string | null;
  sinceMs: number | null;
  until: string | null;
  /** Worked today, "9 sa 3 dk"; null before the first minute. */
  worked: string | null;
  /** Minutes until the shift, in the last hours before it. */
  startsIn: number | null;
  line: DayLine | null;
  /** The next working days after this one. */
  next: NextShift[];
}

function dayLine(cell: DayCell<ReportShift>, now: Date, timeZone: string): DayLine | null {
  const stays = cell.shifts.map((shift) => ({ from: shift.inAt, to: shift.outAt ?? now, open: shift.outAt === null }));
  const points = [...(cell.plan ? [cell.plan.start, cell.plan.end] : []), ...stays.flatMap((stay) => [stay.from, stay.to])].map((at) => at.getTime());
  if (points.length === 0) return null;
  const from = Math.min(...points);
  const width = Math.max(...points) - from;
  if (width < MINUTE) return null;
  const at = (moment: Date) => Math.round(((moment.getTime() - from) / width) * 1000) / 10;
  const part = (a: Date, b: Date) => ({ left: at(a), width: Math.max(0.8, Math.round((at(b) - at(a)) * 10) / 10) });
  const passed = at(now);
  return {
    from: clockAt(new Date(from), timeZone),
    to: clockAt(new Date(from + width), timeZone),
    plan: cell.plan ? part(cell.plan.start, cell.plan.end) : null,
    worked: stays.filter((stay) => stay.to >= stay.from).map((stay) => ({ ...part(stay.from, stay.to), open: stay.open })),
    now: passed >= 0 && passed <= 100 ? passed : null,
  };
}

/** Days that are worked, from the cells of the coming days: no leave, nothing closed. */
function comingShifts(cells: readonly DayCell<ReportShift>[], after: string, locale: PanelLocale, timeZone: string, take: number): NextShift[] {
  return cells
    .filter((cell) => cell.day > after && cell.plan !== null && !cell.leave && !cell.holiday)
    .slice(0, take)
    .map((cell) => ({
      ...dayName(cell.day, locale),
      hours: planText(cell.plan!, timeZone),
      daysAway: Math.round((inUtc(cell.day).getTime() - inUtc(after).getTime()) / 86_400_000),
    }));
}

export function buildToday(input: {
  state: DoorState;
  activeDay: string;
  report: StaffReport<ReportShift>;
  following: StaffReport<ReportShift>;
  locale: PanelLocale;
  now: Date;
  timeZone?: string;
}): TodayView {
  const { state, activeDay, report, following, locale, now } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const cell = report.days.find((day) => day.day === activeDay)!;
  const plan = cell.plan;
  const clock = (at: Date | null) => (at ? clockAt(at, timeZone) : null);
  const kind = ((): TodayKind => {
    if (state.kind === 'in') return state.ask ? 'ask' : 'inside';
    if (cell.shifts.length > 0) return 'done';
    if (cell.leave) return cell.leave === 'sick' ? 'sick' : 'leave';
    if (cell.holiday) return 'closed';
    if (!plan) return 'free';
    if (now < plan.start) return 'before';
    return now < plan.end ? 'started' : 'missed';
  })();
  const startsIn = kind === 'before' ? minutesBetween(now, plan!.start) : null;
  const since = state.kind === 'in' ? state.since : cell.firstIn;
  return {
    day: dayName(activeDay, locale),
    kind,
    plan: plan ? planText(plan, timeZone) : null,
    planEnd: plan ? clockAt(plan.end, timeZone) : null,
    since: clock(since),
    sinceMs: state.kind === 'in' ? state.since.getTime() : null,
    until: clock(cell.lastOut),
    worked: cell.minutes > 0 ? durationText(cell.minutes, locale) : null,
    startsIn: startsIn !== null && startsIn <= SOON_MINUTES ? startsIn : null,
    line: kind === 'leave' || kind === 'sick' || kind === 'closed' || kind === 'free' ? null : dayLine(cell, now, timeZone),
    next: comingShifts([...report.days, ...following.days], activeDay, locale, timeZone, 3),
  };
}

// ─── the plan ─────────────────────────────────────────────────────────────

export interface PlanDay extends DayName {
  today: boolean;
  past: boolean;
  /** "09:00 – 18:00"; null = no work that day. */
  hours: string | null;
  /** Where the shift lies between six in the morning and two at night, in percent: early and late shifts are told apart at a glance. */
  place: { left: number; width: number } | null;
  /** Ends on the next day. */
  overnight: boolean;
  /** Why there is no work, when it is not simply a free day. */
  away: 'leave' | 'sick' | 'closed' | null;
  /** Planned since they last looked: what the day would be otherwise ("09:00 – 18:00", null = free). */
  changed: { usual: string | null } | null;
  /** Their own request that touches the day and waits for an answer. */
  asked: 'leave' | 'sick' | null;
  /** Days off can be asked for. */
  canAsk: boolean;
}

export interface PlanWeek {
  from: string;
  to: string;
  days: PlanDay[];
  /** Planned time of the week, "40 sa". */
  planned: string | null;
}

const [DAY_FROM, DAY_TO] = [6 * 60, 26 * 60];

function placeOf(plan: { start: Date; end: Date }, midnight: Date): PlanDay['place'] {
  const at = (moment: Date) => Math.min(100, Math.max(0, ((minutesBetween(midnight, moment) - DAY_FROM) / (DAY_TO - DAY_FROM)) * 100));
  const left = Math.min(94, at(plan.start));
  return { left, width: Math.max(6, at(plan.end) - left) };
}

export function buildPlanWeeks(input: {
  report: StaffReport<ReportShift> | null;
  range: { from: string; to: string };
  today: string;
  locale: PanelLocale;
  /** Days that were planned since the person last looked, with their usual hours. */
  changed: ReadonlyMap<string, DayHours | null>;
  requests: readonly Pick<RequestView, 'kind' | 'from' | 'to' | 'status'>[];
  canAsk: boolean;
  timeZone?: string;
}): PlanWeek[] {
  const { report, range, today, locale, changed, requests, canAsk } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const open = requests.filter((request) => request.status === 'open' && request.kind !== 'time');
  const cells = new Map((report?.days ?? []).map((cell) => [cell.day, cell]));
  const weeks: PlanWeek[] = [];
  for (let monday = range.from; monday <= range.to; monday = shiftDayKey(monday, 7)) {
    let minutes = 0;
    const days = Array.from({ length: 7 }, (_, index): PlanDay => {
      const day = shiftDayKey(monday, index);
      const cell = cells.get(day);
      const away: PlanDay['away'] = cell?.leave ? cell.leave : cell?.holiday ? 'closed' : null;
      const plan = away ? null : (cell?.plan ?? null);
      if (plan) minutes += minutesBetween(plan.start, plan.end);
      const asked = open.find((request) => request.from <= day && day <= request.to)?.kind as LeaveKind | undefined;
      const usual = changed.get(day);
      return {
        ...dayName(day, locale),
        today: day === today,
        past: day < today,
        hours: plan ? planText(plan, timeZone) : null,
        place: plan ? placeOf(plan, zonedDayStart(day, timeZone)) : null,
        overnight: plan ? dayKeyInZone(new Date(plan.end.getTime() - MINUTE), timeZone) > day : false,
        away,
        changed: usual === undefined || away ? null : { usual: usual ? hoursText(usual) : null },
        asked: asked ?? null,
        canAsk: canAsk && day >= today && !away && !asked,
      };
    });
    weeks.push({ from: monday, to: shiftDayKey(monday, 6), days, planned: minutes > 0 ? durationText(minutes, locale) : null });
  }
  return weeks;
}

// ─── the hours ────────────────────────────────────────────────────────────

export interface StayView {
  id: string;
  in: string;
  out: string | null;
  /** Minutes of its own day, for the form that asks for another time. */
  start: number;
  end: number | null;
  open: boolean;
  note: string | null;
  /** A manager changed it: what the door had written, or `added` when nobody had scanned. */
  corrected: { was: string | null } | null;
}

export interface HoursDay extends DayName {
  today: boolean;
  plan: string | null;
  planStart: number | null;
  planEnd: number | null;
  first: string | null;
  last: string | null;
  total: string | null;
  state: 'done' | 'inside' | 'missing_out' | 'absent' | 'leave' | 'sick' | 'closed' | 'none';
  /** Minutes, as facts. */
  late: number;
  early: number;
  stays: StayView[];
  corrected: boolean;
  /** Their request for another time of this day. */
  asked: { id: string; status: RequestStatus; start: number; end: number | null } | null;
  /** Another time can still be asked for. */
  canAsk: boolean;
}

export interface HoursWeek {
  from: string;
  to: string;
  total: string | null;
  days: HoursDay[];
}

export interface HoursView {
  weeks: HoursWeek[];
  total: string;
  workedDays: number;
  lateCount: number;
  leaveCount: number;
  missingOut: number;
}

export function buildHours(input: {
  report: StaffReport<PanelShift> | null;
  today: string;
  locale: PanelLocale;
  requests: readonly RequestView[];
  /** The first day another time can be asked for; null = the business takes no requests. */
  askFrom: string | null;
  timeZone?: string;
}): HoursView {
  const { report, today, locale, requests, askFrom } = input;
  const timeZone = input.timeZone ?? resolveDisplayTimeZone();
  const clock = (at: Date | null) => (at ? clockAt(at, timeZone) : null);
  const minuteOf = (at: Date, midnight: number) => Math.floor(at.getTime() / MINUTE) - midnight;
  const weeks = new Map<string, HoursWeek & { minutes: number }>();
  for (const cell of report?.days ?? []) {
    if (cell.day > today) continue;
    const weekday = (inUtc(cell.day).getUTCDay() + 6) % 7;
    const monday = shiftDayKey(cell.day, -weekday);
    const week = weeks.get(monday) ?? { from: monday, to: shiftDayKey(monday, 6), total: null, days: [], minutes: 0 };
    weeks.set(monday, week);
    week.minutes += cell.minutes;
    const midnight = Math.floor(zonedDayStart(cell.day, timeZone).getTime() / MINUTE);
    const asked = requests.find((request) => request.kind === 'time' && request.from === cell.day);
    const stays = cell.shifts.map(
      (shift, index): StayView => ({
        id: shift.id,
        in: clockAt(shift.inAt, timeZone),
        out: clock(shift.outAt),
        start: minuteOf(shift.inAt, midnight),
        end: shift.outAt && minuteOf(shift.outAt, midnight),
        open: shift.outAt === null && cell.state === 'inside' && index === cell.shifts.length - 1,
        note: shift.note,
        corrected: shift.editedAt
          ? { was: shift.firstInAt ? `${clockAt(shift.firstInAt, timeZone)} – ${clock(shift.firstOutAt) ?? '?'}` : null }
          : null,
      }),
    );
    const state: HoursDay['state'] =
      cell.state === 'leave'
        ? (cell.leave ?? 'leave')
        : cell.state === 'done' || cell.state === 'inside' || cell.state === 'missing_out' || cell.state === 'absent'
          ? cell.state
          : cell.holiday
            ? 'closed'
            : 'none';
    // A free day without a record says nothing; today is there from the first scan on.
    if (state === 'none' || (state === 'closed' && stays.length === 0)) continue;
    week.days.push({
      ...dayName(cell.day, locale),
      today: cell.day === today,
      plan: cell.plan ? planText(cell.plan, timeZone) : null,
      planStart: cell.plan ? minuteOf(cell.plan.start, midnight) : null,
      planEnd: cell.plan ? minuteOf(cell.plan.end, midnight) : null,
      first: clock(cell.firstIn),
      last: clock(cell.lastOut),
      total: cell.minutes > 0 ? durationText(cell.minutes, locale) : null,
      state,
      late: cell.late,
      early: cell.early,
      stays,
      corrected: stays.some((stay) => stay.corrected !== null),
      asked: asked ? { id: asked.id, status: asked.status, start: asked.start!, end: asked.end } : null,
      canAsk: askFrom !== null && cell.day >= askFrom && asked?.status !== 'open',
    });
  }
  const totals = report?.totals;
  return {
    weeks: [...weeks.values()]
      .filter((week) => week.days.length > 0)
      .map(({ minutes, ...week }) => ({ ...week, days: week.days.reverse(), total: minutes > 0 ? durationText(minutes, locale) : null }))
      .reverse(),
    total: durationText(totals?.minutes ?? 0, locale),
    workedDays: totals?.workedDays ?? 0,
    lateCount: totals?.lateCount ?? 0,
    leaveCount: totals?.leaveCount ?? 0,
    missingOut: totals?.missingOutCount ?? 0,
  };
}
