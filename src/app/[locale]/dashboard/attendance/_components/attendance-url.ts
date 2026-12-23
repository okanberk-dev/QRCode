import { setRestaurantParam } from '@/lib/active-business';
import type { AttendanceTab, PanelLocale } from '@/lib/attendance-panel';
import type { ReportPeriod } from '@/lib/attendance';

/** Address of a tab or a report period; the business always travels with it. */
export function attendanceHref(
  locale: PanelLocale,
  restaurantId: string,
  to: { tab: AttendanceTab; period?: ReportPeriod; day?: string },
): string {
  const params = new URLSearchParams();
  if (to.tab !== 'today') params.set('tab', to.tab);
  if (to.period === 'month') params.set('period', to.period);
  if (to.day) params.set('day', to.day);
  return `/${locale}/dashboard/attendance?${setRestaurantParam(params.toString(), restaurantId)}`;
}

/** The CSV of a report period. */
export function exportHref(restaurantId: string, period: ReportPeriod, day: string, locale: PanelLocale): string {
  return `/api/restaurants/${restaurantId}/attendance/export?${new URLSearchParams({ period, day, locale })}`;
}
