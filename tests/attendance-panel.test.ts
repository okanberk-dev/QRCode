import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReport, sharedPhones, type HoursSource, type ReportLeave, type WeekHours } from '../src/lib/attendance';
import { buildReportView, buildTodayView, toPanelStaff, type PanelShiftSource, type PanelSource } from '../src/lib/attendance-panel';

// What the owner sees (CLAUDE.md §68). 2026-12-21 is a Monday, Istanbul is UTC+3.
const TZ = 'Europe/Istanbul';
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);
const plain = (hours: WeekHours | null): HoursSource => ({ hours, history: [] });
const DAY: WeekHours = [...Array.from({ length: 6 }, () => ({ start: 540, end: 1080 })), null];
const NIGHT: WeekHours = Array.from({ length: 7 }, () => ({ start: 1080, end: 120 }));

const PEOPLE = [
  { id: 'ayse', name: 'Ayşe', hours: null },
  { id: 'can', name: 'Can', hours: null },
  { id: 'gece', name: 'Gece', hours: NIGHT },
];
let n = 0;
const stay = (staffId: string, day: string, inAt: Date, outAt: Date | null, device = staffId, flags: string[] = []) => ({
  id: `s${(n += 1)}`, staffId, day, inAt, outAt, inVia: 'qr', outVia: outAt ? 'qr' : null, inDeviceId: device, outDeviceId: outAt ? device : null,
  inDistance: 12, outDistance: null, note: null, editedAt: null, flags,
});

function source(shifts: ReturnType<typeof stay>[], from: string, to: string, now: Date, leaves: ReportLeave[] = [], holidays: string[] = []): PanelSource {
  const reports = buildReport<PanelShiftSource>({
    staff: PEOPLE.map((p) => ({ id: p.id, startedOn: '2026-12-01', endedOn: null, hours: plain(p.hours) })),
    business: { ...plain(DAY), holidays }, graceMinutes: 5, shifts, leaves, from, to, now, timeZone: TZ,
  });
  return { staff: PEOPLE.map((p) => ({ id: p.id, name: p.name, title: null, archived: false })), reports, shared: sharedPhones(shifts) };
}

describe('today', () => {
  test('who is missing comes first; a night shift that is still running is shown from yesterday', () => {
    const now = at('2026-12-22', '01:10');
    const view = buildTodayView(source([stay('gece', '2026-12-21', at('2026-12-21', '18:02'), null)], '2026-12-21', '2026-12-22', now), now, TZ);
    const night = view.people.find((p) => p.id === 'gece')!;
    assert.deepEqual([night.group, night.day.day, night.plan, night.bars], ['inside', '2026-12-21', { start: -360, end: 120 }, [{ start: -358, end: null }]]);
    assert.deepEqual([view.now, view.axis.from <= -360, view.axis.to >= 1080], [70, true, true]);
    assert.deepEqual(view.counts, { inside: 1, late: 0, waiting: 2, left: 0 });
  });

  test('nobody came for last night’s shift: late until it is over, not expected this evening', () => {
    const person = (now: Date, shifts: ReturnType<typeof stay>[] = []) => {
      const view = buildTodayView(source(shifts, '2026-12-21', '2026-12-23', now), now, TZ);
      const { group, day, waitingFor, plan } = view.people.find((p) => p.id === 'gece')!;
      return [group, day.day, waitingFor, plan?.start];
    };
    assert.deepEqual(person(at('2026-12-21', '23:50')), ['late', '2026-12-21', 350, 1080]);
    assert.deepEqual(person(at('2026-12-22', '00:10')), ['late', '2026-12-21', 370, -360]);
    assert.deepEqual(person(at('2026-12-22', '02:10')), ['waiting', '2026-12-22', 0, 1080]);
    // Already here for tonight: last night is a matter for the report.
    assert.equal(person(at('2026-12-22', '01:30'), [stay('gece', '2026-12-22', at('2026-12-22', '01:00'), null)])[1], '2026-12-22');
  });

  test('whoever comes before midnight for a shift that starts at midnight is inside', () => {
    const desk: WeekHours = Array.from({ length: 7 }, () => ({ start: 0, end: 480 }));
    const now = at('2026-12-22', '23:45');
    const shifts = [stay('desk', '2026-12-22', at('2026-12-21', '23:55'), at('2026-12-22', '08:00')), stay('desk', '2026-12-23', at('2026-12-22', '23:40'), null)];
    const reports = buildReport<PanelShiftSource>({
      staff: [{ id: 'desk', startedOn: '2026-12-01', endedOn: null, hours: plain(desk) }],
      business: plain(DAY), graceMinutes: 5, shifts, leaves: [], from: '2026-12-21', to: '2026-12-23', now, timeZone: TZ,
    });
    const view = buildTodayView({ staff: [{ id: 'desk', name: 'Gece masası', title: null, archived: false }], reports, shared: new Map() }, now, TZ);
    assert.deepEqual(view.counts, { inside: 1, late: 0, waiting: 0, left: 0 });
    const [person] = view.people;
    assert.deepEqual([person.day.day, person.bars, person.plan], ['2026-12-23', [{ start: 1420, end: null }], { start: 1440, end: 1920 }]);
  });

  test('late people wait at the top with the minutes since they were due', () => {
    const now = at('2026-12-22', '09:25');
    const view = buildTodayView(source([stay('can', '2026-12-22', at('2026-12-22', '08:55'), null)], '2026-12-21', '2026-12-22', now), now, TZ);
    assert.deepEqual(view.people.map((p) => [p.id, p.group, p.waitingFor]), [['ayse', 'late', 25], ['can', 'inside', 0], ['gece', 'waiting', 0]]);
    assert.equal(view.people[1].day.shifts[0].inDistance, 12);
  });

  test('on a closed day nobody is waited for, and whoever comes is inside', () => {
    const now = at('2026-12-22', '12:00');
    const today = (shifts: ReturnType<typeof stay>[]) => buildTodayView(source(shifts, '2026-12-21', '2026-12-23', now, [], ['2026-12-22']), now, TZ);
    const quiet = today([]);
    assert.deepEqual([quiet.holiday, quiet.people.map((p) => p.group)], [true, ['off', 'off', 'off']]);
    const came = today([stay('can', '2026-12-22', at('2026-12-22', '10:00'), null)]);
    assert.deepEqual([came.counts, came.people[0].day.late], [{ inside: 1, late: 0, waiting: 0, left: 0 }, 0]);
    // Yesterday's closed day is not today's.
    assert.equal(buildTodayView(source([], '2026-12-21', '2026-12-23', now, [], ['2026-12-21']), now, TZ).holiday, false);
  });
});

describe('a person of the list', () => {
  test('brings what there is of them, with the clock of the business', () => {
    const can = { id: 'can', name: 'Can', title: null, phone: null, email: null, code: '4821', hours: { hours: null }, startedOn: '2026-12-01', endedOn: null, archived: false };
    assert.equal(toPanelStaff(can).records, null);
    const records = { lastShift: '2026-12-22', last: '2026-12-22' };
    assert.deepEqual(toPanelStaff(can, { ...records, insideSince: at('2026-12-22', '09:41'), forgottenSince: null }).records, { ...records, insideSince: '09:41', forgottenSince: null });
  });
});

describe('the report', () => {
  test('sums, the late list and what to look at', () => {
    const now = at('2026-12-23', '20:00');
    const shifts = [
      stay('ayse', '2026-12-21', at('2026-12-21', '09:20'), at('2026-12-21', '18:00')),
      stay('ayse', '2026-12-22', at('2026-12-22', '09:12'), null, 'ayse', ['no_out']),
      stay('can', '2026-12-22', at('2026-12-22', '08:58'), at('2026-12-22', '18:01'), 'ayse', ['new_phone']),
    ];
    const view = buildReportView(source(shifts, '2026-12-21', '2026-12-27', now, [{ staffId: 'can', day: '2026-12-21', kind: 'sick' }]), 'week', '2026-12-23', now, TZ);
    assert.deepEqual([view.from, view.to, view.previous, view.next, view.days.length], ['2026-12-21', '2026-12-27', '2026-12-20', '2026-12-28', 7]);
    assert.deepEqual(view.late, [{ id: 'ayse', name: 'Ayşe', count: 2, minutes: 32 }]);
    assert.equal(view.sum.lateCount, 2);
    assert.equal(view.sum.minutes, 520 + 543);
    assert.deepEqual(view.checks.map((c) => [c.kind, c.name, c.day, c.others]), [
      ['missing_out', 'Ayşe', '2026-12-22', []],
      ['shared_phone', 'Ayşe', '2026-12-22', ['Can']],
      ['new_phone', 'Can', '2026-12-22', []],
    ]);
    const ayse = view.people[0].days;
    assert.deepEqual([ayse[0].in, ayse[0].out, ayse[0].late, ayse[0].plan?.text], ['09:20', '18:00', 20, '09:00 – 18:00']);
    // Midnight is the end of a night shift's own day, not the start of the next.
    assert.equal(view.people[2].days[0].plan?.end, 1560);
  });

  test('a day nobody came although several were expected is pointed out', () => {
    const now = at('2026-12-26', '12:00');
    const empty = (shifts: ReturnType<typeof stay>[], leaves: ReportLeave[] = [], holidays: string[] = []) =>
      buildReportView(source(shifts, '2026-12-21', '2026-12-27', now, leaves, holidays), 'week', '2026-12-23', now, TZ).emptyDays;
    const day = (staffId: string, key: string) => stay(staffId, key, at(key, '09:00'), at(key, '18:00'));
    const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];
    assert.deepEqual(empty([]), week, 'today and tomorrow are not over yet');
    const without = (...days: string[]) => week.filter((key) => !days.includes(key)).map((key) => day('ayse', key));
    assert.deepEqual(empty(without('2026-12-23', '2026-12-24')), ['2026-12-23', '2026-12-24']);
    // One person missing on their own is not a closed business; a closed day has been entered.
    const alone: ReportLeave[] = ['can', 'gece'].map((staffId) => ({ staffId, day: '2026-12-23', kind: 'leave' as const }));
    assert.deepEqual(empty(without('2026-12-23'), alone), []);
    assert.deepEqual(empty(without('2026-12-23'), [], ['2026-12-23']), []);
  });

  test('goes on as far ahead as days off can be marked, 60 days', () => {
    const now = at('2026-12-23', '12:00');
    const month = (day: string, from: string, to: string) => buildReportView(source([], from, to, now), 'month', day, now, TZ);
    const november = month('2026-11-15', '2026-11-01', '2026-11-30');
    assert.deepEqual([november.from, november.to, november.previous, november.next], ['2026-11-01', '2026-11-30', '2026-10-31', '2026-12-01']);
    assert.equal(month('2027-01-05', '2027-01-01', '2027-01-31').next, '2027-02-01');
    assert.equal(month('2027-02-05', '2027-02-01', '2027-02-28').next, null);
  });
});
