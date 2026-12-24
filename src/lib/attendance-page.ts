/**
 * Data of the owner's "Mesai takibi" page (CLAUDE.md §68). Server only; the
 * page and nothing else decides who may see it (canManageAttendance).
 */
import { prisma } from '@/lib/prisma';
import { dayKeyInZone, shiftDayKey } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { isDayKey, periodRange, weekHoursJson, type ReportPeriod } from '@/lib/attendance';
import { loadStaffNoticeInfo, staffNoticeGaps } from '@/lib/legal/staff-notice';
import { loadStaffAccess } from '@/lib/staff-account';
import { countOpenRequests, listOpenRequests } from '@/lib/staff-requests';
import {
  doorUrl,
  loadAttendanceReport,
  loadAttendanceSettings,
  loadPlannedStaff,
  loadStaff,
  loadStaffRecords,
  screenUrl,
  type AttendanceSettingsView,
} from '@/lib/attendance-server';
import {
  ATTENDANCE_TABS,
  buildPlanView,
  buildReportView,
  buildTodayView,
  lastPlannedDay,
  plannableDays,
  toPanelStaff,
  type AttendancePageData,
  type AttendanceTab,
  type PanelSettings,
} from '@/lib/attendance-panel';

export function toPanelSettings(slug: string, settings: AttendanceSettingsView): PanelSettings {
  return {
    isActive: settings.isActive,
    hours: weekHoursJson(settings.hours.hours),
    holidays: [...settings.hours.holidays],
    graceMinutes: settings.graceMinutes,
    weeklyReport: settings.weeklyReport,
    shiftTypes: settings.shiftTypes,
    overtime: settings.overtime,
    requestsOpen: settings.requestsOpen,
    requestMails: settings.requestMails,
    doorMode: settings.doorMode,
    keypad: settings.keypad,
    doorUrl: doorUrl(slug, settings.doorKey),
    nfcUrl: doorUrl(slug, settings.doorKey, 'nfc'),
    screenUrl: screenUrl(slug, settings.screenKey),
    geoCheck: settings.geoCheck,
    geoStrict: settings.geoStrict,
    radiusMeters: settings.radiusMeters,
    place: settings.place
      ? {
          lat: settings.place.lat,
          lng: settings.place.lng,
          accuracy: settings.place.accuracy,
          setOn: settings.place.setAt ? dayKeyInZone(settings.place.setAt, resolveDisplayTimeZone()) : null,
          setAt: settings.place.setAt?.toISOString() ?? null,
        }
      : null,
  };
}

export interface AttendanceQuery {
  tab: AttendanceTab;
  period: ReportPeriod;
  /** Any day of the period; ahead only as far as days off can be marked. */
  day: string;
}

/** `?tab=report&period=month&day=2026-12-01` → a safe query. */
export function readAttendanceQuery(params: { tab?: string; period?: string; day?: string }, now: Date = new Date()): AttendanceQuery {
  const today = dayKeyInZone(now, resolveDisplayTimeZone());
  return {
    tab: ATTENDANCE_TABS.find((tab) => tab === params.tab) ?? 'today',
    period: params.period === 'month' ? 'month' : 'week',
    day: isDayKey(params.day) && params.day <= lastPlannedDay(today) ? params.day : today,
  };
}

export async function loadAttendancePage(restaurantId: string, query: AttendanceQuery, now: Date = new Date()): Promise<AttendancePageData | null> {
  const [business, settings, staffCount, openRequests] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true, slug: true, isActive: true, attendanceEnabled: true, notificationEmail: true, user: { select: { email: true } } },
    }),
    loadAttendanceSettings(restaurantId),
    prisma.staffMember.count({ where: { restaurantId, archivedAt: null } }),
    countOpenRequests([restaurantId]),
  ]);
  if (!business) return null;
  const base: AttendancePageData = {
    restaurantId,
    restaurantName: business.name,
    slug: business.slug,
    reportEmail: business.notificationEmail || business.user?.email || null,
    businessActive: business.isActive,
    moduleEnabled: business.attendanceEnabled,
    settings: settings ? toPanelSettings(business.slug, settings) : null,
    staffCount,
    currentDay: dayKeyInZone(now, resolveDisplayTimeZone()),
    tab: query.tab,
    today: null,
    openRequests,
    requests: [],
    report: null,
    plan: null,
    staff: null,
    noticeGaps: null,
  };
  if (!settings) return base;
  if (query.tab === 'settings') return { ...base, noticeGaps: staffNoticeGaps(await loadStaffNoticeInfo(restaurantId)) };
  if (query.tab === 'staff') {
    const [staff, records, access] = await Promise.all([loadStaff(restaurantId), loadStaffRecords(settings, now), loadStaffAccess(restaurantId, now)]);
    return { ...base, staff: staff.map((person) => toPanelStaff(person, records.get(person.id), access.get(person.id))) };
  }
  if (query.tab === 'today') {
    base.requests = await listOpenRequests(restaurantId);
    const source = await loadAttendanceReport(restaurantId, settings, { from: shiftDayKey(base.currentDay, -1), to: shiftDayKey(base.currentDay, 1) }, now);
    return { ...base, today: buildTodayView(source, now) };
  }
  if (query.tab === 'report') {
    const source = await loadAttendanceReport(restaurantId, settings, periodRange(query.period, query.day), now, { overtime: true });
    return { ...base, report: buildReportView(source, query.period, query.day, now) };
  }
  if (query.tab === 'plan') {
    // An old address opens this week, not one that can no longer be planned.
    const planDay = query.day < plannableDays(base.currentDay).from ? base.currentDay : query.day;
    const { staff, leaves } = await loadPlannedStaff(restaurantId, periodRange('week', planDay));
    return { ...base, plan: buildPlanView(staff, leaves, settings.hours, planDay, base.currentDay) };
  }
  return base;
}
