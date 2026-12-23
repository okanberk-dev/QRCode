/**
 * Data of the owner's "Mesai takibi" page (CLAUDE.md §68). Server only; the
 * page and nothing else decides who may see it (canManageAttendance).
 */
import { prisma } from '@/lib/prisma';
import { dayKeyInZone, shiftDayKey } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { isDayKey, periodRange, weekHoursJson, type ReportPeriod } from '@/lib/attendance';
import {
  doorUrl,
  loadAttendanceReport,
  loadAttendanceSettings,
  loadStaff,
  screenUrl,
  type AttendanceSettingsView,
} from '@/lib/attendance-server';
import {
  ATTENDANCE_TABS,
  buildReportView,
  buildTodayView,
  lastPlannedDay,
  toPanelStaff,
  type AttendancePageData,
  type AttendanceTab,
  type PanelSettings,
} from '@/lib/attendance-panel';

export function toPanelSettings(slug: string, settings: AttendanceSettingsView): PanelSettings {
  return {
    isActive: settings.isActive,
    hours: weekHoursJson(settings.hours.hours),
    graceMinutes: settings.graceMinutes,
    weeklyReport: settings.weeklyReport,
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
  const [business, settings, staffCount] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { id: true, name: true, slug: true, isActive: true, attendanceEnabled: true, notificationEmail: true, user: { select: { email: true } } },
    }),
    loadAttendanceSettings(restaurantId),
    prisma.staffMember.count({ where: { restaurantId, archivedAt: null } }),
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
    tab: query.tab,
    today: null,
    report: null,
    staff: null,
  };
  if (!settings) return base;
  if (query.tab === 'staff') return { ...base, staff: (await loadStaff(restaurantId)).map(toPanelStaff) };
  if (query.tab === 'today') {
    const today = dayKeyInZone(now, resolveDisplayTimeZone());
    const source = await loadAttendanceReport(restaurantId, settings, { from: shiftDayKey(today, -1), to: shiftDayKey(today, 1) }, now);
    return { ...base, today: buildTodayView(source, now) };
  }
  if (query.tab === 'report') {
    const source = await loadAttendanceReport(restaurantId, settings, periodRange(query.period, query.day), now);
    return { ...base, report: buildReportView(source, query.period, query.day, now) };
  }
  return base;
}
