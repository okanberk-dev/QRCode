/**
 * What the pages of the staff panel read (CLAUDE.md §69). Server only: one
 * signed-in person, one business, and never anybody else's records.
 */
import { prisma } from '@/lib/prisma';
import { dayKeyInZone, shiftDayKey } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { periodRange, readDayPlan, usualHoursOn, type DayHours } from '@/lib/attendance';
import { loadAttendanceReport, loadAttendanceSettings, loadOwnWeek, loadStaffMember, type AttendanceSettingsView, type StaffView } from '@/lib/attendance-server';
import type { StaffSession } from '@/lib/staff-account';
import { requestDays } from '@/lib/staff-request-rules';
import { listFreshAnswers, listOwnRequests } from '@/lib/staff-requests';
import { buildHours, buildPlanWeeks, buildToday, type PanelLocale } from '@/lib/staff-panel-view';

type Who = Pick<StaffSession, 'staffId' | 'restaurant'>;

/** The business takes scans and requests right now; the person's own records are readable either way. */
export const isWorkplaceOpen = ({ restaurant }: Pick<StaffSession, 'restaurant'>, settings: AttendanceSettingsView | null): boolean =>
  restaurant.isActive && restaurant.attendanceEnabled && settings !== null && settings.isActive;

/** Days of the plan that were written since the person last looked at it, with the hours they would have otherwise. */
async function loadChangedDays(person: StaffView, settings: AttendanceSettingsView, seenAt: Date | null, today: string): Promise<Map<string, DayHours | null>> {
  if (!seenAt) return new Map();
  const rows = await prisma.staffDayPlan.findMany({
    where: { staffId: person.id, day: { gte: today }, createdAt: { gt: seenAt } },
    select: { day: true, start: true, end: true },
    orderBy: { day: 'asc' },
    take: 60,
  });
  return new Map(
    rows.flatMap(({ day, start, end }): [string, DayHours | null][] => {
      const plan = readDayPlan(start, end);
      return plan === undefined ? [] : [[day, usualHoursOn(day, person.hours, settings.hours)]];
    }),
  );
}

async function loadSeenAt(staffId: string): Promise<Date | null> {
  const row = await prisma.staffMember.findUnique({ where: { id: staffId }, select: { planSeenAt: true } });
  return row?.planSeenAt ?? null;
}

/** Days from today on that were planned since they last looked: the dot on the tab. */
export async function countNewPlanDays(staffId: string, now: Date = new Date()): Promise<number> {
  const seenAt = await loadSeenAt(staffId);
  return seenAt ? prisma.staffDayPlan.count({ where: { staffId, day: { gte: dayKeyInZone(now, resolveDisplayTimeZone()) }, createdAt: { gt: seenAt } } }) : 0;
}

/** They have looked at their plan: what is written from now on is new again. */
export async function markPlanSeen(staffId: string, now: Date = new Date()): Promise<void> {
  await prisma.staffMember.updateMany({ where: { id: staffId }, data: { planSeenAt: now } });
}

export async function loadStaffToday({ staffId, restaurant }: Who, locale: PanelLocale, now: Date = new Date()) {
  const [settings, person, answers, seenAt] = await Promise.all([
    loadAttendanceSettings(restaurant.id),
    loadStaffMember(restaurant.id, staffId, now),
    listFreshAnswers(staffId),
    loadSeenAt(staffId),
  ]);
  if (!settings || !person) return null;
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const [week, changed] = await Promise.all([loadOwnWeek(settings, person, now), loadChangedDays(person, settings, seenAt, today)]);
  const view = buildToday({ ...week, locale, now });
  // The newest finished day whose way out is missing: the person knows best when they left.
  const open = [...week.report.days].reverse().find((cell) => cell.day < week.activeDay && cell.state === 'missing_out');
  const stay = open?.shifts.at(-1);
  const times = buildHours({ report: week.report, today, locale, requests: await listOwnRequests(staffId), askFrom: settings.requestsOpen ? requestDays('time', today, person.startedOn).min : null });
  const days = times.weeks.flatMap((part) => part.days);
  return {
    settings,
    person,
    today,
    view,
    answers,
    /** Newly planned days from today on. */
    changed: [...changed.keys()],
    /** Days of this week that have something on them, newest first. */
    days,
    weekTotal: times.total,
    unfinished: open && stay ? (days.find((day) => day.day === open.day && day.canAsk) ?? null) : null,
  };
}

/** Weeks of the plan that can be turned to: this one and the next, up to two months ahead. */
export const PLAN_WEEKS = 2;
export const PLAN_AHEAD_WEEKS = 8;

export async function loadStaffPlan({ staffId, restaurant }: Who, locale: PanelLocale, page: number, now: Date = new Date()) {
  const settings = await loadAttendanceSettings(restaurant.id);
  if (!settings) return null;
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const from = shiftDayKey(periodRange('week', today).from, page * PLAN_WEEKS * 7);
  const range = { from, to: shiftDayKey(from, PLAN_WEEKS * 7 - 1) };
  const [report, requests, seenAt, person] = await Promise.all([
    loadAttendanceReport(restaurant.id, settings, range, now, { staffId }),
    listOwnRequests(staffId),
    loadSeenAt(staffId),
    loadStaffMember(restaurant.id, staffId, now),
  ]);
  if (!person) return null;
  const changed = await loadChangedDays(report.staff[0] ?? person, settings, seenAt, today);
  const canAsk = settings.requestsOpen && isWorkplaceOpen({ restaurant }, settings);
  return {
    settings,
    person,
    today,
    range,
    weeks: buildPlanWeeks({ report: report.reports[0] ?? null, range, today, locale, changed, requests, canAsk }),
    requests: requests.filter((request) => request.kind !== 'time'),
    canAsk,
  };
}

export async function loadStaffHours({ staffId, restaurant }: Who, locale: PanelLocale, day: string | null, now: Date = new Date()) {
  const [settings, person] = await Promise.all([loadAttendanceSettings(restaurant.id), loadStaffMember(restaurant.id, staffId, now)]);
  if (!settings || !person) return null;
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  const range = periodRange('month', day && day < today ? day : today);
  const [report, requests, first] = await Promise.all([
    loadAttendanceReport(restaurant.id, settings, range, now, { staffId }),
    listOwnRequests(staffId),
    prisma.staffShift.findFirst({ where: { staffId }, orderBy: { day: 'asc' }, select: { day: true } }),
  ]);
  const canAsk = settings.requestsOpen && isWorkplaceOpen({ restaurant }, settings);
  const since = first && first.day < person.startedOn ? first.day : person.startedOn;
  return {
    settings,
    person,
    today,
    range,
    view: buildHours({
      report: report.reports[0] ?? null,
      today,
      locale,
      requests,
      askFrom: canAsk ? requestDays('time', today, person.startedOn).min : null,
    }),
    earlier: range.from > since ? shiftDayKey(range.from, -1) : null,
    later: range.to < today ? shiftDayKey(range.to, 1) : null,
  };
}
