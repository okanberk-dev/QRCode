/**
 * What the panel shows of staff hours (CLAUDE.md §68): plain data for the
 * client, every time already in the business's time zone. Pure and
 * client-safe. The numbers come from `buildReport` (attendance.ts); nothing
 * is counted here a second time.
 */
import {
  ATTENDANCE_LIMITS,
  clockAt,
  clockText,
  daysBetween,
  lateRanking,
  overtimeRanking,
  periodRange,
  readShiftFlags,
  usualHoursOn,
  weekHoursJson,
  type BusinessHours,
  type DayCell,
  type DayHours,
  type DayState,
  type HoursSource,
  type LeaveKind,
  type OvertimeRule,
  type ReportPeriod,
  type ReportShift,
  type ShiftFlag,
  type ShiftType,
  type StaffReport,
  type StaffTotals,
  type WeekHours,
} from '@/lib/attendance';
import { countDays, dayKeyInZone, shiftDayKey, zonedDayStart } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { NO_ACCESS, type StaffAccess } from '@/lib/staff-access';
import type { OpenRequestView } from '@/lib/staff-request-rules';

export type PanelLocale = 'tr' | 'en';
export type ScanVia = 'qr' | 'nfc' | 'screen' | 'manual';

/** A staff member as the panel lists them. `hours` null = the business hours. */
export interface PanelStaff {
  id: string;
  name: string;
  title: string | null;
  phone: string | null;
  email: string | null;
  code: string;
  hours: (number[] | null)[] | null;
  startedOn: string;
  endedOn: string | null;
  archived: boolean;
  /** How they get into their own panel (CLAUDE.md §69). */
  access: StaffAccess;
  /** What there is of them, for choosing the last day; null = nothing yet, or not asked for. */
  records: PanelRecords | null;
}

export interface PanelRecords {
  /** The last day with a scan or an entered time. */
  lastShift: string | null;
  /** The last day there is something of them, a day off too. */
  last: string;
  /** "09:41" while they are at work. */
  insideSince: string | null;
  /** The same, when it is so long ago that the way out was probably forgotten. */
  forgottenSince: string | null;
}

/** One stay. `start` / `end` are minutes after midnight of its working day (over 1440 = the next day). */
export interface PanelShift {
  id: string;
  in: string;
  out: string | null;
  start: number;
  end: number | null;
  inVia: ScanVia;
  outVia: ScanVia | null;
  inDistance: number | null;
  outDistance: number | null;
  note: string | null;
  edited: boolean;
  flags: ShiftFlag[];
}

export interface PanelDay {
  day: string;
  state: DayState;
  /** Planned hours, minutes after midnight of `day`. */
  plan: { start: number; end: number; text: string } | null;
  in: string | null;
  out: string | null;
  minutes: number;
  late: number;
  early: number;
  leave: LeaveKind | null;
  /** Worked on a day that was not planned. */
  extra: boolean;
  /** Put on the list that day, after the planned hours had begun. */
  joined: boolean;
  /** Scanning was stopped (or the module off) when the shift began: nobody could check in. */
  paused: boolean;
  /** The business is closed that day. */
  holiday: boolean;
  shifts: PanelShift[];
  /** Names of people who used the same phone that day. */
  sharedWith: string[];
}

export interface PanelPerson {
  id: string;
  name: string;
  title: string | null;
  archived: boolean;
  days: PanelDay[];
  totals: StaffTotals;
}

/** The database row of a stay, as far as the panel needs it. */
export interface PanelShiftSource extends ReportShift {
  inVia: string;
  outVia: string | null;
  inDistance: number | null;
  outDistance: number | null;
  note: string | null;
  editedAt: Date | null;
}

export interface PanelSource {
  staff: readonly { id: string; name: string; title: string | null; archived: boolean }[];
  reports: readonly StaffReport<PanelShiftSource>[];
  shared: ReadonlyMap<string, readonly string[]>;
}

export function toPanelStaff(
  staff: {
    id: string;
    name: string;
    title: string | null;
    phone: string | null;
    email: string | null;
    code: string;
    hours: { hours: WeekHours | null };
    startedOn: string;
    endedOn: string | null;
    archived: boolean;
  },
  records?: Omit<PanelRecords, 'insideSince' | 'forgottenSince'> & { insideSince: Date | null; forgottenSince: Date | null },
  access: StaffAccess = NO_ACCESS,
): PanelStaff {
  const { hours, ...rest } = staff;
  return {
    id: rest.id,
    name: rest.name,
    title: rest.title,
    phone: rest.phone,
    email: rest.email,
    code: rest.code,
    hours: hours.hours ? weekHoursJson(hours.hours) : null,
    startedOn: rest.startedOn,
    endedOn: rest.endedOn,
    archived: rest.archived,
    access,
    records: records
      ? { ...records, insideSince: records.insideSince && clockAt(records.insideSince), forgottenSince: records.forgottenSince && clockAt(records.forgottenSince) }
      : null,
  };
}

const VIAS: readonly ScanVia[] = ['qr', 'nfc', 'screen', 'manual'];
const viaOf = (value: string | null): ScanVia | null => VIAS.find((via) => via === value) ?? (value ? 'qr' : null);

function toPanelDay(cell: DayCell<PanelShiftSource>, names: ReadonlyMap<string, string>, shared: readonly string[], timeZone: string): PanelDay {
  const midnight = zonedDayStart(cell.day, timeZone).getTime();
  const minutesOf = (at: Date) => Math.floor((at.getTime() - midnight) / 60_000);
  const plan = cell.plan ? { start: minutesOf(cell.plan.start), end: minutesOf(cell.plan.end) } : null;
  return {
    day: cell.day,
    state: cell.state,
    plan: plan ? { ...plan, text: `${clockText(plan.start)} – ${clockText(plan.end)}` } : null,
    in: cell.firstIn ? clockAt(cell.firstIn, timeZone) : null,
    out: cell.lastOut ? clockAt(cell.lastOut, timeZone) : null,
    minutes: cell.minutes,
    late: cell.late,
    early: cell.early,
    leave: cell.leave,
    extra: cell.extra,
    joined: cell.joined,
    paused: cell.paused,
    holiday: cell.holiday,
    shifts: cell.shifts.map((shift) => ({
      id: shift.id,
      in: clockAt(shift.inAt, timeZone),
      out: shift.outAt ? clockAt(shift.outAt, timeZone) : null,
      start: minutesOf(shift.inAt),
      end: shift.outAt ? minutesOf(shift.outAt) : null,
      inVia: viaOf(shift.inVia) ?? 'qr',
      outVia: viaOf(shift.outVia),
      inDistance: shift.inDistance,
      outDistance: shift.outDistance,
      note: shift.note,
      edited: shift.editedAt !== null,
      flags: readShiftFlags(shift.flags),
    })),
    sharedWith: shared.flatMap((id) => names.get(id) ?? []),
  };
}

function toPeople(source: PanelSource, timeZone: string): PanelPerson[] {
  const names = new Map(source.staff.map((s) => [s.id, s.name]));
  const byId = new Map(source.reports.map((report) => [report.staffId, report]));
  return source.staff.flatMap((person) => {
    const report = byId.get(person.id);
    if (!report) return [];
    return [
      {
        id: person.id,
        name: person.name,
        title: person.title,
        archived: person.archived,
        days: report.days.map((cell) => toPanelDay(cell, names, source.shared.get(`${person.id}|${cell.day}`) ?? [], timeZone)),
        totals: report.totals,
      },
    ];
  });
}

// ─── today ────────────────────────────────────────────────────────────────

/** Where a person stands now, most urgent first. */
export const TODAY_GROUPS = ['late', 'missing_out', 'inside', 'waiting', 'done', 'absent', 'leave', 'off'] as const;
export type TodayGroup = (typeof TODAY_GROUPS)[number];

export interface TodayPerson {
  id: string;
  name: string;
  title: string | null;
  group: TodayGroup;
  day: PanelDay;
  /** Minutes after midnight of TODAY, for the day line; yesterday evening is negative. */
  plan: { start: number; end: number } | null;
  bars: { start: number; end: number | null }[];
  /** Minutes past the planned start, only while they are not here yet. */
  waitingFor: number;
}

export interface TodayView {
  day: string;
  /** The business is closed today. */
  holiday: boolean;
  /** Minutes after midnight now. */
  now: number;
  /** The part of the day the line shows, whole hours. */
  axis: { from: number; to: number };
  people: TodayPerson[];
  counts: { inside: number; late: number; waiting: number; left: number };
}

/**
 * Which day a person is in now. Usually today's; a night shift belongs to the
 * day it began on, and whoever comes at 23:40 for a shift that starts at
 * midnight is already in tomorrow's.
 */
function currentDay(days: readonly PanelDay[], today: string): PanelDay | undefined {
  const now = days.find((d) => d.day === today);
  const inside = days.find((d) => d.day !== today && d.state === 'inside');
  // Nobody came for last night's shift, and it is not over yet.
  const missed = now?.shifts.length === 0 ? days.find((d) => d.day < today && d.state === 'late') : undefined;
  return inside ?? missed ?? now;
}

/** `source` covers yesterday to tomorrow (see currentDay). */
export function buildTodayView(source: PanelSource, now: Date, timeZone: string = resolveDisplayTimeZone()): TodayView {
  const today = dayKeyInZone(now, timeZone);
  const minute = Math.floor((now.getTime() - zonedDayStart(today, timeZone).getTime()) / 60_000);
  const people = toPeople(source, timeZone)
    .filter((person) => !person.archived)
    .flatMap((person): TodayPerson[] => {
      const day = currentDay(person.days, today);
      if (!day) return [];
      const shift = (countDays(today, day.day) - 1) * 24 * 60;
      const plan = day.plan ? { start: day.plan.start + shift, end: day.plan.end + shift } : null;
      return [
        {
          id: person.id,
          name: person.name,
          title: person.title,
          group: day.state,
          day,
          plan,
          bars: day.shifts.map((s) => ({ start: s.start + shift, end: s.end === null ? null : s.end + shift })),
          waitingFor: day.state === 'late' && plan ? Math.max(0, minute - plan.start) : 0,
        },
      ];
    });
  people.sort((a, b) => TODAY_GROUPS.indexOf(a.group) - TODAY_GROUPS.indexOf(b.group));
  const edges = people.flatMap((p) => [
    ...(p.plan ? [p.plan.start, p.plan.end] : []),
    ...p.bars.flatMap((bar) => [bar.start, bar.end ?? minute]),
  ]);
  const from = edges.length ? Math.min(...edges, minute) : 9 * 60;
  const to = edges.length ? Math.max(...edges, minute) : 18 * 60;
  const count = (group: TodayGroup) => people.filter((p) => p.group === group).length;
  return {
    day: today,
    holiday: people.some((p) => p.day.day === today && p.day.holiday),
    now: minute,
    axis: { from: Math.floor((from - 20) / 60) * 60, to: Math.ceil((to + 20) / 60) * 60 },
    people,
    counts: { inside: count('inside'), late: count('late'), waiting: count('waiting'), left: count('done') },
  };
}

// ─── the report ───────────────────────────────────────────────────────────

/** Something the owner should look at once. */
export interface ReportCheck {
  kind: 'missing_out' | 'shared_phone' | 'new_phone' | 'unclear_place';
  staffId: string;
  name: string;
  day: string;
  /** The other people, for `shared_phone`. */
  others: string[];
}

export interface ReportView {
  period: ReportPeriod;
  from: string;
  to: string;
  /** Any day of the period before / after; `next` goes as far as days off can be marked ahead. */
  previous: string;
  next: string | null;
  today: string;
  days: string[];
  people: PanelPerson[];
  sum: StaffTotals;
  /** Who came late, most often first. */
  late: { id: string; name: string; count: number; minutes: number }[];
  /** Who worked over the weekly limit, most first. */
  overtime: { id: string; name: string; minutes: number }[];
  /** Days nobody came although several people were expected: a holiday that was not entered, most likely. */
  emptyDays: string[];
  checks: ReportCheck[];
}

const EMPTY_TOTALS: StaffTotals = {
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

/** Days off can be marked this far ahead, so the report opens these days too. */
export function lastPlannedDay(today: string): string {
  return shiftDayKey(today, ATTENDANCE_LIMITS.leaveDaysMax);
}

export function buildReportView(source: PanelSource, period: ReportPeriod, day: string, now: Date, timeZone: string = resolveDisplayTimeZone()): ReportView {
  const { from, to } = periodRange(period, day);
  const today = dayKeyInZone(now, timeZone);
  const people = toPeople(source, timeZone);
  const names = new Map(people.map((p) => [p.id, p.name]));
  const sum = people.reduce<StaffTotals>((acc, person) => {
    const next = { ...acc };
    for (const key of Object.keys(next) as (keyof StaffTotals)[]) next[key] += person.totals[key];
    return next;
  }, EMPTY_TOTALS);
  const seenPairs = new Set<string>();
  const checks: ReportCheck[] = [];
  for (const person of people) {
    for (const cell of person.days) {
      const add = (kind: ReportCheck['kind'], others: string[] = []) =>
        checks.push({ kind, staffId: person.id, name: person.name, day: cell.day, others });
      if (cell.state === 'missing_out') add('missing_out');
      if (cell.sharedWith.length > 0) {
        // One line for the pair, not one for each of them.
        const pair = `${cell.day}|${[person.name, ...cell.sharedWith].sort().join('|')}`;
        if (!seenPairs.has(pair)) add('shared_phone', cell.sharedWith);
        seenPairs.add(pair);
      }
      if (cell.shifts.some((s) => s.flags.includes('new_phone'))) add('new_phone');
      if (cell.shifts.some((s) => s.flags.includes('unclear_place'))) add('unclear_place');
    }
  }
  checks.sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name, 'tr'));
  const days = daysBetween(from, to);
  const after = shiftDayKey(to, 1);
  return {
    period,
    from,
    to,
    previous: shiftDayKey(from, -1),
    next: after <= lastPlannedDay(today) ? after : null,
    today,
    days,
    people,
    sum,
    late: lateRanking(source.reports).map((r) => ({
      id: r.staffId,
      name: names.get(r.staffId) ?? '',
      count: r.totals.lateCount,
      minutes: r.totals.lateMinutes,
    })),
    overtime: overtimeRanking(source.reports).map((r) => ({ id: r.staffId, name: names.get(r.staffId) ?? '', minutes: r.totals.overtimeMinutes })),
    emptyDays: days.filter((_, i) => {
      const cells = people.map((person) => person.days[i]);
      return cells.filter((cell) => cell.state === 'absent').length > 1 && cells.every((cell) => cell.shifts.length === 0 && cell.state !== 'late' && cell.state !== 'waiting');
    }),
    checks,
  };
}

// ─── the shift plan ───────────────────────────────────────────────────────

/** `[start, end]` in minutes after midnight, or a day without work. */
export type PlanHours = [number, number] | 'off';

export interface PlanDay {
  day: string;
  /** Planned for this day alone; null = the usual hours. */
  set: PlanHours | null;
  usual: PlanHours;
  leave: LeaveKind | null;
  /** They do not work here yet. */
  before: boolean;
}

export interface PlanPerson {
  id: string;
  name: string;
  title: string | null;
  phone: string | null;
  days: PlanDay[];
  /** What was set in the week before, day by day. */
  lastWeek: (PlanHours | null)[];
}

export interface PlanView {
  from: string;
  to: string;
  previous: string | null;
  next: string | null;
  today: string;
  days: string[];
  /** Days of this week the business is closed. */
  holidays: string[];
  people: PlanPerson[];
}

/** Plans can still be put right this far back. */
export function firstPlannedDay(today: string): string {
  return shiftDayKey(today, -62);
}

/** The days a plan may be written for: whole weeks, every one the panel can open. */
export function plannableDays(today: string): { from: string; to: string } {
  return { from: periodRange('week', firstPlannedDay(today)).from, to: periodRange('week', lastPlannedDay(today)).to };
}

const planHours = (hours: DayHours | null): PlanHours => (hours ? [hours.start, hours.end] : 'off');

/** `staff` with the plan of this week and the one before. */
export function buildPlanView(
  staff: readonly { id: string; name: string; title: string | null; phone: string | null; startedOn: string; hours: HoursSource }[],
  leaves: readonly { staffId: string; day: string; kind: LeaveKind }[],
  business: BusinessHours,
  day: string,
  today: string,
): PlanView {
  const { from, to } = periodRange('week', day);
  const days = daysBetween(from, to);
  const leaveBy = new Map(leaves.map((leave) => [`${leave.staffId}|${leave.day}`, leave.kind]));
  const setOn = (person: { hours: HoursSource }, key: string): PlanHours | null => {
    const hours = person.hours.days?.get(key);
    return hours === undefined ? null : planHours(hours);
  };
  const before = shiftDayKey(from, -1);
  const after = shiftDayKey(to, 1);
  return {
    from,
    to,
    previous: before >= firstPlannedDay(today) ? before : null,
    next: after <= lastPlannedDay(today) ? after : null,
    today,
    days,
    holidays: days.filter((key) => business.holidays?.includes(key)),
    people: staff.map((person) => ({
      id: person.id,
      name: person.name,
      title: person.title,
      phone: person.phone,
      days: days.map((key) => ({
        day: key,
        set: setOn(person, key),
        usual: planHours(usualHoursOn(key, person.hours, business)),
        leave: leaveBy.get(`${person.id}|${key}`) ?? null,
        before: key < person.startedOn,
      })),
      lastWeek: days.map((key) => setOn(person, shiftDayKey(key, -7))),
    })),
  };
}

// ─── settings ─────────────────────────────────────────────────────────────

export interface PanelSettings {
  isActive: boolean;
  /** Monday first, `[start, end]` in minutes after midnight, null = closed. */
  hours: (number[] | null)[];
  /** Days the business is closed for everyone, in order. */
  holidays: string[];
  graceMinutes: number;
  weeklyReport: boolean;
  shiftTypes: ShiftType[];
  overtime: OvertimeRule;
  /** Staff can ask for days off and corrections; the business gets a mail for each. */
  requestsOpen: boolean;
  requestMails: boolean;
  doorMode: 'print' | 'screen';
  keypad: boolean;
  /** Printed code, NFC tag and door screen addresses. */
  doorUrl: string;
  nfcUrl: string;
  screenUrl: string;
  geoCheck: boolean;
  geoStrict: boolean;
  radiusMeters: number;
  /** `setAt` tells two saves of one day apart, for the computer that waits for the phone. */
  place: { lat: number; lng: number; accuracy: number | null; setOn: string | null; setAt: string | null } | null;
}

export type AttendanceTab = 'today' | 'report' | 'plan' | 'staff' | 'settings';
export const ATTENDANCE_TABS: readonly AttendanceTab[] = ['today', 'plan', 'report', 'staff', 'settings'];

/** Everything the page needs for the open tab; the other tabs' data is null. */
export interface AttendancePageData {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  /** Where the weekly mail goes. */
  reportEmail: string | null;
  /** False while the whole business is paused: the door takes no scans then either. */
  businessActive: boolean;
  moduleEnabled: boolean;
  /** Null until the setup is finished: the page shows the wizard. */
  settings: PanelSettings | null;
  /** People who work here now; the page asks for the first one when it is 0. */
  staffCount: number;
  /** The day it is now at the business; first, last and closed days are chosen around it. */
  currentDay: string;
  tab: AttendanceTab;
  today: TodayView | null;
  /** What staff ask for and nobody has answered: how many, and on the today tab what. */
  openRequests: number;
  requests: OpenRequestView[];
  report: ReportView | null;
  plan: PlanView | null;
  /** Also there while the module is off, next to the report: people can still be deleted. */
  staff: PanelStaff[] | null;
  /** What the privacy notice for staff cannot name yet; only on the settings tab. */
  noticeGaps: { address: boolean; contact: boolean } | null;
}
