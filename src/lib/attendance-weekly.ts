/**
 * The Monday e-mail "Haftalık mesai raporu" (CLAUDE.md §68): who gets it,
 * last week's numbers, sending. Runs inside the weekly-digest cron. The
 * numbers are the report page's own (`buildReportView`), so the mail and the
 * page it opens never disagree.
 */
import { prisma } from '@/lib/prisma';
import { MAIL_SEND_GAP_MS } from '@/lib/email-internal';
import { sendAttendanceWeeklyEmail } from '@/lib/email';
import { claimOnce, onceId, releaseClaim, type OnceKey } from '@/lib/email/lifecycle';
import { notifyOpsOfMailFailure } from '@/lib/email/ops-alert';
import type { AttendanceWeeklyParams } from '@/lib/email/templates/attendance-weekly';
import { periodRange, weekStartOf, weekdayOf } from '@/lib/attendance';
import { buildReportView, type ReportView } from '@/lib/attendance-panel';
import { syncDoorPauses } from '@/lib/attendance-pauses';
import { ATTENDANCE_SETTINGS_SELECT, loadAttendanceReport, toSettingsView } from '@/lib/attendance-server';
import { dayKeyInZone, shiftDayKey } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

/** The Monday of the last week that is over, by the business's own calendar. */
export function lastFullWeek(now: Date, timeZone: string = resolveDisplayTimeZone()): string {
  return shiftDayKey(weekStartOf(dayKeyInZone(now, timeZone)), -7);
}

/**
 * On Tuesday the daily mail job runs this once more, for what failed on
 * Monday or was not reached in time. Each business gets one mail per week, so
 * only the missing ones go out.
 */
export function isCatchUpDay(now: Date, timeZone: string = resolveDisplayTimeZone()): boolean {
  return weekdayOf(dayKeyInZone(now, timeZone)) === 1;
}

/**
 * A week with records is always worth a mail. A planned week without any is
 * worth one warning ("is the code still at the door?"), not one every Monday:
 * `usedBefore` = somebody scanned in the week before, or the business had just
 * been set up. While the owner has paused the scans the plan says nothing,
 * everyone would read "did not come".
 */
export function worthSending(view: Pick<ReportView, 'sum'>, scansOn: boolean, usedBefore: boolean): boolean {
  return view.sum.workedDays > 0 || (scansOn && usedBefore && view.sum.plannedMinutes > 0);
}

/** Was the door in use in the week before `week`? New businesses count as if. */
async function wasUsedBefore(restaurantId: string, setUpOn: string, week: string): Promise<boolean> {
  const before = shiftDayKey(week, -7);
  if (setUpOn >= before) return true;
  const shift = await prisma.staffShift.findFirst({ where: { restaurantId, day: { gte: before, lt: week } }, select: { id: true } });
  return shift !== null;
}

export function weeklyReportEmail(business: { notificationEmail: string | null; user: { email: string } | null }): string | null {
  return business.notificationEmail?.trim() || business.user?.email.trim() || null;
}

/** The report of the week as the mail shows it. Names and hours only. */
export function weeklyMailParams(input: {
  view: ReportView;
  restaurantId: string;
  restaurantName: string;
  graceMinutes: number;
  locale: 'tr' | 'en';
  appUrl: string;
}): AttendanceWeeklyParams {
  const { view, restaurantId } = input;
  const page = `${input.appUrl.replace(/\/+$/, '')}/${input.locale}/dashboard/attendance?restaurantId=${encodeURIComponent(restaurantId)}`;
  const missing = new Map<string, { name: string; days: string[] }>();
  for (const check of view.checks) {
    if (check.kind !== 'missing_out') continue;
    const entry = missing.get(check.staffId) ?? { name: check.name, days: [] };
    entry.days.push(check.day);
    missing.set(check.staffId, entry);
  }
  return {
    restaurantName: input.restaurantName,
    from: view.from,
    to: view.to,
    graceMinutes: input.graceMinutes,
    lateCount: view.sum.lateCount,
    lateMinutes: view.sum.lateMinutes,
    minutes: view.sum.minutes,
    workedDays: view.sum.workedDays,
    late: view.late.map(({ name, count, minutes }) => ({ name, count, minutes })),
    // The report's order of people, not the order of the days.
    missingOut: view.people.flatMap((person) => missing.get(person.id) ?? []),
    emptyDays: view.emptyDays,
    people: view.people.map(({ name, totals }) => ({
      name,
      workedDays: totals.workedDays,
      minutes: totals.minutes,
      lateCount: totals.lateCount,
      absentCount: totals.absentCount,
      leaveCount: totals.leaveCount,
      missingOutCount: totals.missingOutCount,
      overtimeMinutes: totals.overtimeMinutes,
    })),
    reportUrl: `${page}&tab=report&period=week&day=${view.from}`,
    settingsUrl: `${page}&tab=settings`,
  };
}

export interface AttendanceWeeklyResult {
  /** Monday of the week the mails are about. */
  week: string;
  businesses: number;
  sent: number;
  /** This week's mail went out in an earlier run. */
  alreadySent: number;
  /** Nothing planned and nothing worked, or nobody has scanned for weeks. */
  nothingToReport: number;
  noAddress: number;
  failed: number;
  /** Not reached before the deadline; sent on Tuesday (isCatchUpDay) or by `/api/cron/weekly-digest?only=attendance`. */
  leftOver: number;
  durationMs: number;
}

export interface AttendanceWeeklyIo {
  send: typeof sendAttendanceWeeklyEmail;
  sleep: (ms: number) => Promise<void>;
  alert: typeof notifyOpsOfMailFailure;
}

const DEFAULT_IO: AttendanceWeeklyIo = {
  send: sendAttendanceWeeklyEmail,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  alert: notifyOpsOfMailFailure,
};

export async function runAttendanceWeekly(
  options: {
    now?: Date;
    /** `Date.now()` value after which no further mail is started. */
    deadline?: number;
    /** Only these businesses (tests, sending one again by hand). */
    restaurantIds?: string[];
    appUrl?: string;
    io?: Partial<AttendanceWeeklyIo>;
  } = {},
): Promise<AttendanceWeeklyResult> {
  const startedAt = Date.now();
  const now = options.now ?? new Date();
  const deadline = options.deadline ?? Infinity;
  const appUrl = options.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.buaze.com';
  const io = { ...DEFAULT_IO, ...options.io };
  const week = lastFullWeek(now);
  const range = periodRange('week', week);
  // The mail goes out at noon on Monday, when a way out forgotten on Sunday
  // evening is not 20 hours old yet and would count as time still running.
  // Read as of a day later, a week that is over is over for everyone.
  const asOf = new Date(now.getTime() + 24 * 60 * 60_000);
  const onceKey = (restaurantId: string): OnceKey => ({ type: 'attendance_weekly', restaurantId, occasion: week });

  // Whatever opened or closed a door without saying so is written down here.
  await syncDoorPauses(options.restaurantIds ? { id: { in: options.restaurantIds } } : {}, now).catch((err: unknown) =>
    console.error('[attendance-weekly] pauses not checked', { error: err instanceof Error ? err.name : 'unknown' }),
  );
  const rows = await prisma.attendanceSettings.findMany({
    where: {
      weeklyReport: true,
      ...(options.restaurantIds ? { restaurantId: { in: options.restaurantIds } } : {}),
      restaurant: {
        isActive: true,
        attendanceEnabled: true,
        staffMembers: { some: { archivedAt: null } },
        OR: [{ userId: null }, { user: { isActive: true, scheduledDeletionAt: null } }],
      },
    },
    orderBy: { createdAt: 'asc' },
    select: {
      ...ATTENDANCE_SETTINGS_SELECT,
      restaurant: { select: { name: true, notificationEmail: true, userId: true, user: { select: { email: true, locale: true } } } },
    },
  });
  const done = new Set(
    (
      await prisma.lifecycleEmailLog.findMany({
        where: { id: { in: rows.map((row) => onceId(onceKey(row.restaurantId))) } },
        select: { id: true },
      })
    ).map((log) => log.id),
  );

  const result: AttendanceWeeklyResult = {
    week,
    businesses: rows.length,
    sent: 0,
    alreadySent: 0,
    nothingToReport: 0,
    noAddress: 0,
    failed: 0,
    leftOver: 0,
    durationMs: 0,
  };

  for (const { restaurant, ...row } of rows) {
    const { restaurantId } = row;
    const key = onceKey(restaurantId);
    if (done.has(onceId(key))) {
      result.alreadySent += 1;
      continue;
    }
    if (Date.now() >= deadline) {
      result.leftOver += 1;
      continue;
    }
    const to = weeklyReportEmail(restaurant);
    if (!to) {
      result.noAddress += 1;
      continue;
    }
    const locale = restaurant.user?.locale === 'en' ? 'en' : 'tr';
    let claimed = false;
    try {
      const settings = toSettingsView(row);
      const view = buildReportView(await loadAttendanceReport(restaurantId, settings, range, asOf, { overtime: true }), 'week', week, asOf);
      const usedBefore =
        view.sum.workedDays > 0 || (await wasUsedBefore(restaurantId, dayKeyInZone(settings.createdAt, resolveDisplayTimeZone()), week));
      if (!worthSending(view, settings.isActive, usedBefore)) {
        result.nothingToReport += 1;
        continue;
      }
      claimed = await claimOnce(key, { userId: restaurant.userId, metadata: { week } });
      if (!claimed) {
        result.alreadySent += 1;
        continue;
      }
      // Before every mail, the first one too: the weekly digest has just sent its own.
      await io.sleep(MAIL_SEND_GAP_MS);
      const report = weeklyMailParams({ view, restaurantId, restaurantName: restaurant.name, graceMinutes: settings.graceMinutes, locale, appUrl });
      if (!(await io.send({ to, locale, restaurantId, report }))) throw new Error('send_returned_false');
      result.sent += 1;
    } catch (err) {
      result.failed += 1;
      const reason = err instanceof Error ? err.message.slice(0, 200) : 'unknown';
      console.error('[attendance-weekly] failed', { restaurantId, week, reason });
      // The sender answers false (or throws while rendering) only when no mail
      // left, so the week is open again for the next run.
      if (claimed) await releaseClaim(key).catch(() => console.error('[attendance-weekly] claim not released', { restaurantId, week }));
      await io
        .alert({ template: 'attendance-weekly', recipient: to, reason, userLocale: locale, metadata: { restaurantId, week } })
        .catch(() => undefined);
    }
  }
  if (result.leftOver > 0) console.error('[attendance-weekly] out of time', { week, leftOver: result.leftOver });
  result.durationMs = Date.now() - startedAt;
  return result;
}
