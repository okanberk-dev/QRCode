// Download of the hours (CLAUDE.md §68). Works while the module is off: the
// employer has to keep these records for years.
import { attendanceCsv, attendanceCsvName } from '@/lib/attendance-export';
import { attendanceRoute } from '@/lib/attendance-gate';
import { buildReportView } from '@/lib/attendance-panel';
import { readAttendanceQuery } from '@/lib/attendance-page';
import { periodRange } from '@/lib/attendance';
import { AttendanceError, loadAttendanceReport, loadAttendanceSettings } from '@/lib/attendance-server';
import { withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

export const GET = withServerTiming(
  attendanceRoute<{ id: string }>({ name: 'export', perMinute: 20, change: false }, async ({ req, business, audit }) => {
    const query = req.nextUrl.searchParams;
    const now = new Date();
    const { period, day } = readAttendanceQuery({ period: query.get('period') ?? undefined, day: query.get('day') ?? undefined }, now);
    const settings = await loadAttendanceSettings(business.id);
    if (!settings) throw new AttendanceError('NOT_SET_UP');
    const source = await loadAttendanceReport(business.id, settings, periodRange(period, day), now, { overtime: true });
    const report = buildReportView(source, period, day, now);
    await audit('export', { from: report.from, to: report.to, people: report.people.length });
    return new Response(attendanceCsv({ report, employment: source.staff, locale: query.get('locale') === 'en' ? 'en' : 'tr' }), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${attendanceCsvName(business.slug, report)}"`,
      },
    });
  }),
);
