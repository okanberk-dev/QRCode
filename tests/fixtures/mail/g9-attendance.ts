// g9 — weekly staff hours (attendance-weekly, render-only).
import { renderAttendanceWeekly, type AttendanceWeeklyParams, type AttendanceWeeklyPerson } from '../../../src/lib/email/templates/attendance-weekly';
import { APP_URL, LONG_NAME, LONG_URL, LONG_WORD, type MailFixture } from './_env';

const PAGE = `${APP_URL}/tr/dashboard/attendance?restaurantId=clx9f3k2a0001abcdefghijkl`;

export const weeklyPerson = (name: string, over: Partial<AttendanceWeeklyPerson> = {}): AttendanceWeeklyPerson => ({
  name,
  workedDays: 6,
  minutes: 3240,
  lateCount: 0,
  absentCount: 0,
  leaveCount: 0,
  missingOutCount: 0,
  overtimeMinutes: 0,
  ...over,
});

export const ATTENDANCE_WEEK: AttendanceWeeklyParams = {
  restaurantName: 'Örnek Kafe',
  from: '2026-12-14',
  to: '2026-12-20',
  graceMinutes: 5,
  lateCount: 7,
  lateMinutes: 124,
  minutes: 13_330,
  workedDays: 26,
  late: [
    { name: 'Mehmet Kaya', count: 4, minutes: 81 },
    { name: 'Can Aydın', count: 2, minutes: 31 },
    { name: 'Ayşe Yılmaz', count: 1, minutes: 12 },
  ],
  missingOut: [
    { name: 'Can Aydın', days: ['2026-12-18', '2026-12-15'] },
    { name: 'Elif Demir', days: ['2026-12-19'] },
  ],
  emptyDays: [],
  people: [
    weeklyPerson('Ayşe Yılmaz', { minutes: 3210, lateCount: 1, overtimeMinutes: 150 }),
    weeklyPerson('Can Aydın', { minutes: 2130, lateCount: 2, missingOutCount: 2 }),
    weeklyPerson('Deniz Şahin', { workedDays: 3, minutes: 1615, leaveCount: 3 }),
    weeklyPerson('Elif Demir', { workedDays: 5, minutes: 2145, absentCount: 1, missingOutCount: 1 }),
    weeklyPerson('Mehmet Kaya', { minutes: 4230, lateCount: 4, overtimeMinutes: 1170 }),
  ],
  reportUrl: `${PAGE}&tab=report&period=week&day=2026-12-14`,
  settingsUrl: `${PAGE}&tab=settings`,
};

const LARGE_TEAM = Array.from({ length: 40 }, (_, i) => weeklyPerson(`Personel ${i + 1}`, i % 3 === 0 ? { lateCount: 2, absentCount: 1 } : {}));

const fixture = (variant: string, params: Partial<AttendanceWeeklyParams>, stress = false): MailFixture => ({
  id: variant ? `attendance-weekly:${variant}` : 'attendance-weekly',
  template: 'attendance-weekly',
  ...(stress ? { stress } : {}),
  render: async (locale) => renderAttendanceWeekly({ ...ATTENDANCE_WEEK, ...params }, locale),
});

export const FIXTURES_G9: MailFixture[] = [
  fixture('', {}),
  fixture('nobody-late', { lateCount: 0, lateMinutes: 0, late: [], missingOut: [], people: ATTENDANCE_WEEK.people.map((p) => ({ ...p, lateCount: 0, missingOutCount: 0 })) }),
  fixture('empty-day', { emptyDays: ['2026-12-17', '2026-12-18'] }),
  fixture('no-records', {
    workedDays: 0,
    minutes: 0,
    lateCount: 0,
    lateMinutes: 0,
    late: [],
    missingOut: [],
    people: ATTENDANCE_WEEK.people.map((p) => weeklyPerson(p.name, { workedDays: 0, minutes: 0, absentCount: 6 })),
  }),
  fixture('large-team', {
    lateCount: 28,
    lateMinutes: 350,
    late: LARGE_TEAM.filter((p) => p.lateCount > 0).map((p) => ({ name: p.name, count: 2, minutes: 25 })),
    missingOut: LARGE_TEAM.slice(0, 15).map((p) => ({ name: p.name, days: ['2026-12-14'] })),
    people: LARGE_TEAM,
  }),
  fixture(
    'stress',
    {
      restaurantName: LONG_NAME,
      from: '2026-12-28',
      to: '2027-01-03',
      late: [{ name: LONG_WORD, count: 21, minutes: 5999 }],
      missingOut: [{ name: LONG_NAME, days: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'] }],
      people: [weeklyPerson(LONG_WORD.slice(0, 60), { minutes: 5999, lateCount: 7, absentCount: 7, leaveCount: 7 }), weeklyPerson(LONG_NAME.slice(0, 60), { workedDays: 0, minutes: 0 })],
      reportUrl: LONG_URL,
      settingsUrl: LONG_URL,
    },
    true,
  ),
];
