import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport,
  checkDistance,
  clockText,
  dayForScan,
  dayRanges,
  distanceMeters,
  doorState,
  readShiftFlags,
  durationText,
  historyAfterChange,
  historyAfterReturn,
  holidaysAfter,
  hoursOn,
  isDayKey,
  isEasyCode,
  isStaffCode,
  lateRanking,
  newStaffCode,
  parseClock,
  parseStaffLines,
  pausesAfter,
  pausesJson,
  periodRange,
  readHolidays,
  readHoursHistory,
  readPauses,
  readWeekHours,
  sharedPhones,
  shortStaffName,
  weekHoursJson,
  weekStartOf,
  weekdayOf,
  type HoursSource,
  type ReportInput,
  type ReportShift,
  type WeekHours,
} from '../src/lib/attendance';

// "Mesai takibi" rules (CLAUDE.md §68). Istanbul is UTC+3 all year; 2026-12-21
// is a Monday.
const TZ = 'Europe/Istanbul';
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);

const DAY: WeekHours = [
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 540, end: 1080 },
  { start: 600, end: 960 },
  null,
];
// 17:00–02:00, closed on Monday.
const NIGHT: WeekHours = [null, ...Array.from({ length: 6 }, () => ({ start: 1020, end: 120 }))];
const plain = (hours: WeekHours | null): HoursSource => ({ hours, history: [] });

let n = 0;
const shift = (staffId: string, day: string, inAt: Date, outAt: Date | null): ReportShift => ({ id: `s${(n += 1)}`, staffId, day, inAt, outAt });

const report = (over: Partial<ReportInput> & { shifts?: ReportShift[] }) =>
  buildReport({
    staff: [{ id: 'a', startedOn: '2026-12-01', endedOn: null, hours: plain(null) }],
    business: plain(DAY),
    graceMinutes: 5,
    shifts: [],
    leaves: [],
    from: '2026-12-21',
    to: '2026-12-27',
    now: at('2026-12-28', '12:00'),
    timeZone: TZ,
    ...over,
  });

describe('hours', () => {
  test('a week is stored as seven pairs and read back unchanged', () => {
    assert.deepEqual(readWeekHours(weekHoursJson(DAY)), DAY);
    assert.equal(readWeekHours([[540, 1080]]), null);
    assert.equal(readWeekHours([[540, 540], null, null, null, null, null, null]), null, 'a day cannot start and end at once');
    assert.equal(readWeekHours([[540, 1440], null, null, null, null, null, null]), null);
    assert.equal(readWeekHours('x'), null);
  });

  test('clock text and typing', () => {
    assert.equal(clockText(545), '09:05');
    assert.equal(clockText(1500), '01:00');
    for (const text of ['9:05', '09.05', '0905', ' 9 05 ']) assert.equal(parseClock(text), 545, text);
    for (const text of ['24:00', '9:60', '9', 'abc', '']) assert.equal(parseClock(text), null, text);
    assert.equal(durationText(490, 'tr'), '8 sa 10 dk');
    assert.equal(durationText(480, 'en'), '8h');
    assert.equal(durationText(7, 'tr'), '7 dk');
  });

  test('a person without own hours follows the business, own hours win', () => {
    assert.deepEqual(hoursOn('2026-12-21', plain(null), plain(DAY)), { start: 540, end: 1080 });
    assert.deepEqual(hoursOn('2026-12-22', plain(NIGHT), plain(DAY)), { start: 1020, end: 120 });
    assert.equal(hoursOn('2026-12-21', plain(NIGHT), plain(DAY)), null, 'own day off beats the business hours');
    assert.equal(hoursOn('2026-12-27', null, plain(DAY)), null);
  });

  test('changing the hours leaves past days as they were', () => {
    const late: WeekHours = DAY.map((d) => (d ? { start: 660, end: 1200 } : null));
    const history = historyAfterChange(plain(DAY), '2026-12-23', '2026-11-01');
    const changed: HoursSource = { hours: late, history };
    assert.equal(hoursOn('2026-12-22', null, changed)?.start, 540);
    assert.equal(hoursOn('2026-12-23', null, changed)?.start, 660);
    // A second change on the same day keeps the one real past version.
    assert.deepEqual(historyAfterChange(changed, '2026-12-23', '2026-11-01'), history);
    // Hours that were never in force on a past day leave no trace.
    assert.deepEqual(historyAfterChange(plain(DAY), '2026-12-23', '2026-12-23'), []);
    // Round trip through JSON, broken entries dropped.
    assert.deepEqual(readHoursHistory([{ until: '2026-12-22', hours: weekHoursJson(DAY) }, { until: 'x' }, null]), history);
    assert.deepEqual(readHoursHistory([{ until: '2026-12-22', hours: null }]), [{ until: '2026-12-22', hours: null }]);
  });
});

describe('days', () => {
  test('weeks start on Monday, months know their length', () => {
    assert.equal(weekdayOf('2026-12-21'), 0);
    assert.equal(weekStartOf('2026-12-27'), '2026-12-21');
    assert.deepEqual(periodRange('week', '2026-12-23'), { from: '2026-12-21', to: '2026-12-27' });
    assert.deepEqual(periodRange('month', '2026-12-23'), { from: '2026-12-01', to: '2026-12-31' });
    assert.deepEqual(periodRange('month', '2028-02-10'), { from: '2028-02-01', to: '2028-02-29' });
    assert.ok(isDayKey('2026-12-23'));
    assert.ok(!isDayKey('2026-02-30'));
  });

  test('a scan belongs to the shift it is for, also after midnight', () => {
    const night = (day: string) => hoursOn(day, plain(NIGHT), plain(DAY));
    assert.equal(dayForScan(at('2026-12-22', '16:50'), night, TZ), '2026-12-22');
    // Came back from a break at 00:40: still Tuesday's night shift.
    assert.equal(dayForScan(at('2026-12-23', '00:40'), night, TZ), '2026-12-22');
    // After the shift ended: a new calendar day.
    assert.equal(dayForScan(at('2026-12-23', '03:00'), night, TZ), '2026-12-23');
    // Early for a shift that starts just after midnight.
    const early: WeekHours = Array.from({ length: 7 }, () => ({ start: 30, end: 480 }));
    assert.equal(dayForScan(at('2026-12-22', '23:50'), (day) => hoursOn(day, null, plain(early)), TZ), '2026-12-23');
    // No plan at all: the calendar day.
    assert.equal(dayForScan(at('2026-12-27', '11:00'), (day) => hoursOn(day, null, plain(DAY)), TZ), '2026-12-27');
  });

  test('back a few minutes after closing time is still the evening that ended', () => {
    const night = (day: string) => hoursOn(day, plain(NIGHT), plain(DAY));
    const left = { day: '2026-12-22', outAt: at('2026-12-23', '02:03') };
    assert.equal(dayForScan(at('2026-12-23', '02:10'), night, TZ, left), '2026-12-22');
    // Hours later it is a new day, and the next evening belongs to itself.
    assert.equal(dayForScan(at('2026-12-23', '05:10'), night, TZ, left), '2026-12-23');
    assert.equal(dayForScan(at('2026-12-23', '16:50'), night, TZ, left), '2026-12-23');
  });
});

describe('times without scans', () => {
  const stopped = at('2026-12-21', '15:00');
  const started = at('2026-12-24', '10:00');

  test('a pause opens once, closes once and survives the database', () => {
    const none = readPauses(null);
    assert.equal(pausesAfter(none, true, stopped), none, 'open and nothing written down: nothing to do');
    const running = pausesAfter(none, false, stopped);
    assert.deepEqual(running, [{ from: stopped, to: null }]);
    assert.equal(pausesAfter(running, false, started), running, 'closed twice is one pause');
    const over = pausesAfter(running, true, started);
    assert.deepEqual(readPauses(JSON.parse(JSON.stringify(pausesJson(over)))), [{ from: stopped, to: started }]);
    assert.deepEqual(readPauses([{ from: 'x', to: null }, null, { from: stopped.toISOString(), to: 'x' }]), []);
  });

  test('nobody is absent, late or planned for a shift that began while the door took no scans', () => {
    const [r] = report({
      pauses: [{ from: stopped, to: started }],
      shifts: [
        shift('a', '2026-12-21', at('2026-12-21', '09:00'), at('2026-12-21', '14:00')),
        shift('a', '2026-12-24', at('2026-12-24', '10:05'), at('2026-12-24', '18:00')),
      ],
    });
    // Monday began before the pause; Tuesday and Wednesday lie in it; on
    // Thursday nobody could scan at nine; Friday is an ordinary day again.
    assert.deepEqual(r.days.slice(0, 5).map((d) => [d.state, d.paused, d.late]), [
      ['done', false, 0],
      ['off', true, 0],
      ['off', true, 0],
      ['done', true, 0],
      ['absent', false, 0],
    ]);
    assert.notEqual(r.days[1].plan, null, 'the hours are still shown');
    assert.equal(r.totals.absentCount, 2, 'Friday and Saturday');
    assert.equal(r.totals.plannedMinutes, 540 + 540 + 360);
  });

  test('leaving early is not held against anyone either on such a day', () => {
    const [r] = report({
      pauses: [{ from: stopped, to: started }],
      shifts: [shift('a', '2026-12-24', at('2026-12-24', '10:05'), at('2026-12-24', '15:00'))],
    });
    assert.deepEqual([r.days[3].early, r.totals.earlyCount, r.totals.minutes], [0, 0, 295]);
  });

  test('a pause that still runs excuses what has begun, not what is ahead', () => {
    const now = at('2026-12-22', '09:30');
    const [r] = report({ pauses: [{ from: stopped, to: null }], now });
    assert.deepEqual(r.days.slice(1, 3).map((d) => [d.state, d.paused]), [['off', true], ['waiting', false]]);
  });
});

describe('closed days', () => {
  test('are kept in order, once each, and never without a limit', () => {
    assert.deepEqual(readHolidays(['2026-12-31', 'x', '2026-10-29', '2026-12-31', null]), ['2026-10-29', '2026-12-31']);
    assert.deepEqual(readHolidays({}), []);
    const some = holidaysAfter(['2026-10-29'], ['2027-01-01', '2026-12-31'], true);
    assert.deepEqual(some, ['2026-10-29', '2026-12-31', '2027-01-01']);
    assert.deepEqual(holidaysAfter(some, ['2026-12-31', '2026-12-30'], false), ['2026-10-29', '2027-01-01']);
    const years = Array.from({ length: 500 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
    const kept = holidaysAfter([], years, true);
    assert.deepEqual([kept.length, kept.at(-1)], [400, years.at(-1)], 'the oldest go first');
    assert.deepEqual(dayRanges(some), [{ from: '2026-10-29', to: '2026-10-29' }, { from: '2026-12-31', to: '2027-01-01' }]);
    assert.deepEqual(dayRanges([]), []);
  });

  test('nobody is expected then, not even with hours of their own', () => {
    const business = { ...plain(DAY), holidays: ['2026-12-23'] };
    assert.equal(hoursOn('2026-12-23', null, business), null);
    assert.equal(hoursOn('2026-12-23', plain(NIGHT), business), null);
    assert.deepEqual(hoursOn('2026-12-24', null, business), { start: 540, end: 1080 });
    // Whoever comes anyway is recorded on that day.
    assert.equal(dayForScan(at('2026-12-23', '10:00'), (day) => hoursOn(day, null, business), TZ), '2026-12-23');
  });

  test('do not count as absent, planned or late; work on them does', () => {
    const [r] = report({
      business: { ...plain(DAY), holidays: ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-27'] },
      shifts: [shift('a', '2026-12-22', at('2026-12-22', '11:00'), at('2026-12-22', '13:00'))],
      leaves: [{ staffId: 'a', day: '2026-12-23', kind: 'sick' }],
    });
    assert.deepEqual(r.days.map((d) => [d.state, d.holiday]), [
      ['off', true],
      ['done', true],
      ['leave', true],
      ['absent', false],
      ['absent', false],
      ['absent', false],
      ['off', true],
    ]);
    assert.deepEqual([r.days[1].late, r.days[1].early, r.days[1].extra, r.days[1].minutes], [0, 0, true, 120]);
    assert.deepEqual([r.totals.plannedMinutes, r.totals.leaveCount, r.totals.absentCount, r.totals.workedDays], [540 + 540 + 360, 0, 3, 1]);
    // Before their first day a person has no closed day either.
    const [later] = report({ business: { ...plain(DAY), holidays: ['2026-12-21'] }, staff: [{ id: 'a', startedOn: '2026-12-23', endedOn: null, hours: plain(null) }] });
    assert.equal(later.days[0].holiday, false);
  });
});

describe('the report', () => {
  test('late counts from the planned start and only past the tolerance', () => {
    const [r] = report({
      shifts: [
        shift('a', '2026-12-21', at('2026-12-21', '08:55'), at('2026-12-21', '18:04')),
        shift('a', '2026-12-22', at('2026-12-22', '09:05'), at('2026-12-22', '18:00')),
        shift('a', '2026-12-23', at('2026-12-23', '09:18'), at('2026-12-23', '17:30')),
      ],
    });
    assert.deepEqual(r.days.slice(0, 3).map((d) => [d.state, d.late, d.early]), [
      ['done', 0, 0],
      ['done', 0, 0],
      ['done', 18, 30],
    ]);
    assert.equal(r.totals.lateCount, 1);
    assert.equal(r.totals.lateMinutes, 18);
    assert.equal(r.totals.earlyCount, 1);
    assert.equal(r.totals.minutes, 549 + 535 + 492);
    // Thursday, Friday and Saturday were planned and nobody came; Sunday is off.
    assert.equal(r.totals.absentCount, 3);
    assert.equal(r.days[6].state, 'off');
    assert.equal(r.totals.plannedMinutes, 5 * 540 + 360);
  });

  test('leaving for a break adds up and never makes the return late', () => {
    const [r] = report({
      to: '2026-12-21',
      shifts: [
        shift('a', '2026-12-21', at('2026-12-21', '13:30'), at('2026-12-21', '18:00')),
        shift('a', '2026-12-21', at('2026-12-21', '09:00'), at('2026-12-21', '12:30')),
      ],
    });
    assert.equal(r.days[0].late, 0);
    assert.equal(r.days[0].minutes, 270 + 210);
    assert.equal(r.days[0].firstIn?.getTime(), at('2026-12-21', '09:00').getTime());
    assert.equal(r.days[0].early, 0);
    assert.equal(r.totals.workedDays, 1);
  });

  test('a forgotten check-out is reported and adds no time', () => {
    const [r] = report({ to: '2026-12-21', shifts: [shift('a', '2026-12-21', at('2026-12-21', '09:00'), null)] });
    assert.equal(r.days[0].state, 'missing_out');
    assert.equal(r.days[0].minutes, 0);
    assert.equal(r.totals.missingOutCount, 1);
    assert.equal(r.totals.absentCount, 0);
  });

  test('today moves from waiting to late to absent, and inside counts live', () => {
    const states = (['08:30', '09:04', '09:06', '18:30'] as const).map(
      (clock) => report({ to: '2026-12-21', now: at('2026-12-21', clock) })[0].days[0].state,
    );
    assert.deepEqual(states, ['waiting', 'waiting', 'late', 'absent']);
    const [r] = report({
      to: '2026-12-21',
      now: at('2026-12-21', '11:00'),
      shifts: [shift('a', '2026-12-21', at('2026-12-21', '09:00'), null)],
    });
    assert.equal(r.days[0].state, 'inside');
    assert.equal(r.days[0].minutes, 120);
  });

  test('the time worked is the difference of the two times shown, whatever the seconds were', () => {
    const seconds = (day: string, clock: string) => new Date(`${day}T${clock}+03:00`);
    const [r] = report({
      to: '2026-12-22',
      shifts: [
        shift('a', '2026-12-21', seconds('2026-12-21', '08:55:40'), seconds('2026-12-21', '18:02:10')),
        shift('a', '2026-12-22', seconds('2026-12-22', '09:05:59'), seconds('2026-12-22', '17:54:30')),
      ],
    });
    assert.equal(r.days[0].minutes, 547);
    // 09:05 is within five minutes, 17:54 is six minutes early.
    assert.deepEqual([r.days[1].late, r.days[1].early], [0, 6]);
  });

  test('leave is neither absent nor planned, a day off worked is extra', () => {
    const [r] = report({
      from: '2026-12-26',
      leaves: [{ staffId: 'a', day: '2026-12-26', kind: 'leave' }],
      shifts: [shift('a', '2026-12-27', at('2026-12-27', '10:00'), at('2026-12-27', '15:00'))],
    });
    assert.deepEqual(r.days.map((d) => [d.state, d.extra]), [
      ['leave', false],
      ['done', true],
    ]);
    assert.equal(r.totals.plannedMinutes, 0);
    assert.equal(r.totals.leaveCount, 1);
    assert.equal(r.totals.absentCount, 0);
    assert.equal(r.days[1].late, 0);
  });

  test('someone who comes in on a day off is not late, does not leave early and had nothing planned', () => {
    const day = { from: '2026-12-22', to: '2026-12-22' };
    const shifts = [shift('a', '2026-12-22', at('2026-12-22', '13:00'), at('2026-12-22', '16:00'))];
    const [r] = report({ ...day, shifts, leaves: [{ staffId: 'a', day: '2026-12-22', kind: 'leave' }] });
    assert.deepEqual([r.days[0].state, r.days[0].late, r.days[0].early, r.days[0].minutes], ['done', 0, 0, 180]);
    assert.deepEqual([r.totals.plannedMinutes, r.totals.lateCount, r.totals.earlyCount, r.totals.minutes], [0, 0, 0, 180]);
    // The same day without the day off counts.
    assert.equal(report({ ...day, shifts })[0].days[0].late, 240);
  });

  test('days off count where there was work, and end with the job', () => {
    const off = (day: string) => ({ staffId: 'a', day, kind: 'leave' as const });
    const week = ['21', '22', '23', '24', '25', '26', '27'].map((d) => off(`2026-12-${d}`));
    const [r] = report({ leaves: week });
    assert.deepEqual([r.days[6].state, r.totals.leaveCount], ['leave', 6], 'a closed Sunday is not a used day');
    const [left] = report({ leaves: week, staff: [{ id: 'a', startedOn: '2026-12-01', endedOn: '2026-12-22', hours: plain(null) }] });
    assert.deepEqual(left.days.map((d) => d.state), ['leave', 'leave', 'off', 'off', 'off', 'off', 'off']);
    assert.equal(left.totals.leaveCount, 2);
  });

  test('nothing is expected before the first or after the last day of a person', () => {
    const [r] = report({ staff: [{ id: 'a', startedOn: '2026-12-23', endedOn: '2026-12-24', hours: plain(null) }] });
    assert.deepEqual(r.days.map((d) => d.state), ['off', 'off', 'absent', 'absent', 'off', 'off', 'off']);
  });

  test('hours that had begun before a person was added do not count on that first day', () => {
    const added = (time: string) => [{ id: 'a', startedOn: '2026-12-22', endedOn: null, hours: plain(null), addedAt: at('2026-12-22', time) }];
    const noon = at('2026-12-22', '12:00');
    const [late] = report({ staff: added('11:00'), now: noon });
    assert.deepEqual([late.days[1].state, late.days[1].joined, late.totals.plannedMinutes], ['off', true, 0]);
    assert.notEqual(late.days[1].plan, null, 'the hours are still shown');
    const [came] = report({ staff: added('11:00'), now: noon, shifts: [shift('a', '2026-12-22', at('2026-12-22', '11:20'), null)] });
    assert.deepEqual([came.days[1].state, came.days[1].late, came.days[1].extra], ['inside', 0, false]);
    // Added before the hours began: expected like everybody else.
    assert.equal(report({ staff: added('08:30'), now: noon })[0].days[1].state, 'late');
    // The next day is an ordinary one.
    assert.equal(report({ staff: added('11:00'), now: at('2026-12-23', '12:00') })[0].days[2].state, 'late');
    // With a first day further back nothing is held against them before they were on the list either:
    // nobody could scan for them. Hours entered for such a day count like on any other.
    const earlier = { staff: [{ ...added('11:00')[0], startedOn: '2026-12-21' }], now: at('2026-12-22', '19:00') };
    const [back] = report(earlier);
    assert.deepEqual([back.days.slice(0, 2).map((d) => [d.state, d.joined]), back.totals.plannedMinutes], [[['off', true], ['off', true]], 0]);
    const [entered] = report({ ...earlier, shifts: [shift('a', '2026-12-21', at('2026-12-21', '09:40'), at('2026-12-21', '18:00'))] });
    assert.deepEqual([entered.days[0].state, entered.days[0].joined, entered.days[0].late, entered.totals.plannedMinutes], ['done', false, 40, 540]);
  });

  test('out before the planned end is a break until the day is over, then an early leave', () => {
    const shifts = [shift('a', '2026-12-21', at('2026-12-21', '09:00'), at('2026-12-21', '15:00'))];
    const during = report({ from: '2026-12-21', to: '2026-12-21', shifts, now: at('2026-12-21', '15:30') })[0].days[0];
    assert.deepEqual([during.state, during.early], ['done', 0]);
    const evening = report({ from: '2026-12-21', to: '2026-12-21', shifts, now: at('2026-12-21', '18:00') })[0].days[0];
    assert.equal(evening.early, 180);
  });

  test('someone who comes back is not absent for the time they were away', () => {
    const own: WeekHours = [{ start: 600, end: 960 }, ...Array.from({ length: 6 }, () => null)];
    const source: HoursSource = { hours: own, history: [] };
    const history = historyAfterReturn(source, '2026-12-08', '2026-12-21');
    const back: HoursSource = { hours: own, history };
    assert.deepEqual(hoursOn('2026-12-07', back, plain(DAY)), { start: 600, end: 960 }, 'before leaving: own hours');
    assert.equal(hoursOn('2026-12-14', back, plain(DAY)), null, 'away: nothing expected, not the business hours');
    assert.deepEqual(hoursOn('2026-12-28', back, plain(DAY)), { start: 600, end: 960 });
    // Back the next day: nothing to remember.
    assert.deepEqual(historyAfterReturn(source, '2026-12-21', '2026-12-21'), []);
    // Back at noon: that day is not expected any more either, the next one is.
    const noon: HoursSource = { hours: own, history: historyAfterReturn(source, '2026-12-08', '2026-12-28') };
    assert.equal(hoursOn('2026-12-28', noon, plain(DAY)), null);
    assert.deepEqual(hoursOn('2027-01-04', noon, plain(DAY)), { start: 600, end: 960 });
  });

  test('a night shift is one day, late at 17:20', () => {
    const [r] = report({
      staff: [{ id: 'a', startedOn: '2026-12-01', endedOn: null, hours: plain(NIGHT) }],
      from: '2026-12-22',
      to: '2026-12-22',
      shifts: [shift('a', '2026-12-22', at('2026-12-22', '17:20'), at('2026-12-23', '02:03'))],
    });
    assert.equal(r.days[0].late, 20);
    assert.equal(r.days[0].early, 0);
    assert.equal(r.days[0].minutes, 523);
  });

  test('people late most often come first', () => {
    const late = (id: string, day: string, clock: string) => shift(id, day, at(day, clock), at(day, '18:00'));
    const ranked = lateRanking(
      report({
        staff: ['a', 'b', 'c'].map((id) => ({ id, startedOn: '2026-12-01', endedOn: null, hours: plain(null) })),
        shifts: [
          late('a', '2026-12-21', '10:30'),
          late('b', '2026-12-21', '09:10'),
          late('b', '2026-12-22', '09:12'),
          late('c', '2026-12-21', '09:02'),
        ],
      }),
    );
    assert.deepEqual(ranked.map((r) => r.staffId), ['b', 'a']);
  });

  test('300 people over a month stay fast', () => {
    const staff = Array.from({ length: 300 }, (_, i) => ({ id: `p${i}`, startedOn: '2026-11-01', endedOn: null, hours: plain(null) }));
    const began = performance.now();
    const rows = report({ staff, from: '2026-12-01', to: '2026-12-31' });
    assert.equal(rows.length, 300);
    assert.ok(performance.now() - began < 400, 'the report is built in well under half a second');
  });
});

describe('the door', () => {
  test('offers the way out while inside, asks after 12 hours, starts anew after 20', () => {
    const open = { inAt: at('2026-12-21', '09:00'), outAt: null };
    assert.deepEqual(doorState(null, at('2026-12-21', '09:00')), { kind: 'out' });
    assert.deepEqual(doorState(open, at('2026-12-21', '18:00')), { kind: 'in', since: open.inAt, ask: false });
    assert.deepEqual(doorState(open, at('2026-12-21', '22:00')), { kind: 'in', since: open.inAt, ask: true });
    assert.deepEqual(doorState(open, at('2026-12-22', '08:55')), { kind: 'out' });
    assert.deepEqual(doorState({ ...open, outAt: at('2026-12-21', '18:00') }, at('2026-12-21', '18:01')), { kind: 'out' });
  });

  test('coming in again closes the question of the forgotten way out', () => {
    // Sunday 20:00 without a way out, back on Monday 08:55: Sunday is "missing", not "inside".
    const sunday = { ...shift('a', '2026-12-20', at('2026-12-20', '20:00'), null), flags: ['no_out'] };
    const monday = shift('a', '2026-12-21', at('2026-12-21', '08:55'), null);
    assert.deepEqual(doorState(sunday, at('2026-12-21', '08:56')), { kind: 'out' });
    const [r] = report({ from: '2026-12-20', to: '2026-12-21', shifts: [sunday, monday], now: at('2026-12-21', '09:00') });
    assert.deepEqual(r.days.map((d) => d.state), ['missing_out', 'inside']);
    assert.deepEqual(readShiftFlags(['no_out', 'x', 'new_phone']), ['new_phone', 'no_out']);
  });

  test('one phone used for two people on one day is pointed out, on both of them', () => {
    const scan = (staffId: string, day: string, inDeviceId: string | null, outDeviceId: string | null) => ({ staffId, day, inDeviceId, outDeviceId });
    const shared = sharedPhones([
      scan('a', '2026-12-21', 'p1', 'p1'),
      scan('b', '2026-12-21', 'p2', 'p1'),
      scan('c', '2026-12-21', 'p3', null),
      // The same phone another day is a new owner, not a shared phone.
      scan('c', '2026-12-22', 'p1', 'p1'),
      scan('d', '2026-12-22', null, null),
    ]);
    assert.deepEqual([...shared.entries()].sort(), [
      ['a|2026-12-21', ['b']],
      ['b|2026-12-21', ['a']],
    ]);
  });

  test('distance: the error margin helps a little, a vague position does not open the door', () => {
    const place = { lat: 41.0369, lng: 28.985 };
    assert.equal(distanceMeters(place, place), 0);
    const far = { lat: 41.0369 + 0.0045, lng: 28.985 }; // about 500 m
    assert.ok(Math.abs(distanceMeters(place, far) - 500) < 5);
    assert.equal(checkDistance({ ...place, accuracy: 20 }, place, 150).ok, true);
    assert.deepEqual(checkDistance({ ...far, accuracy: 30 }, place, 150), { ok: false, reason: 'TOO_FAR', meters: 500 });
    const vague = checkDistance({ ...far, accuracy: 3000 }, place, 150);
    assert.equal(vague.ok, false);
    assert.equal(!vague.ok && vague.reason, 'UNCLEAR');
    // "Approximate location" whose centre happens to fall on the door proves nothing.
    assert.deepEqual(checkDistance({ ...place, accuracy: 3000 }, place, 150), { ok: false, reason: 'UNCLEAR', meters: 0 });
    // A weak signal indoors still counts in the person's favour, up to 100 m.
    assert.equal(checkDistance({ lat: 41.0369 + 0.00215, lng: 28.985, accuracy: 220 }, place, 150).ok, true);
  });
});

describe('the staff list', () => {
  test('one person per line, the job after a comma', () => {
    assert.deepEqual(parseStaffLines('Ayşe Yılmaz, Garson\n\n  Mehmet   Kaya\nayşe yılmaz, garson\nCan;Mutfak'), [
      { name: 'Ayşe Yılmaz', title: 'Garson', phone: null, email: null },
      { name: 'Mehmet Kaya', title: null, phone: null, email: null },
      { name: 'Can', title: 'Mutfak', phone: null, email: null },
    ]);
  });

  test('two people of one name are two people; only the same line twice is a repeat', () => {
    const list = parseStaffLines('Ali Can, Garson\nAli Can, Aşçı\nAli Can\nAli Can, Garson\nAli Can, Garson, 0532 123 45 67');
    assert.deepEqual(list.map(({ title, phone }) => [title, phone]), [['Garson', null], ['Aşçı', null], [null, null], ['Garson', '0532 123 45 67']]);
  });

  test('one person per line: numbers and dashes in front are not part of the name', () => {
    const names = (text: string) => parseStaffLines(text).map(({ name, title }) => [name, title]);
    assert.deepEqual(names('1. Ali Can - Garson\n2) Elif Su\n- Derya Ay, Kasa\n• Can Er\n4\tEce Tan\tAşçı\n5.Umut'), [
      ['Ali Can', 'Garson'],
      ['Elif Su', null],
      ['Derya Ay', 'Kasa'],
      ['Can Er', null],
      ['Ece Tan', 'Aşçı'],
      ['Umut', null],
    ]);
    assert.deepEqual(names('Ayşe Yılmaz-Kaya'), [['Ayşe Yılmaz-Kaya', null]]);
  });

  test('one person per line: a phone number is no job', () => {
    const phones = (text: string) => parseStaffLines(text).map(({ name, title, phone }) => [name, title, phone]);
    assert.deepEqual(phones('- Derya Ay, 0533 222 11 00\nAli Can 0532-111-22-33, Garson\nElif, Kasa, +90 (532) 123 45 67\nCan\t5321234567\tBarista'), [
      ['Derya Ay', null, '0533 222 11 00'],
      ['Ali Can', 'Garson', '0532-111-22-33'],
      ['Elif', 'Kasa', '+90 (532) 123 45 67'],
      ['Can', 'Barista', '5321234567'],
    ]);
    // A number with a digit missing is a phone to correct, not a job.
    assert.deepEqual(phones('Ece, 0532 123 45'), [['Ece', null, '0532 123 45']]);
    // A date stays where it was; a national id is no business of this list.
    assert.deepEqual(phones('Ece, 12.05.2024\nUmut, 12345678901\nCan 12345678901, Garson'), [['Ece', '12.05.2024', null], ['Umut', null, null], ['Can', 'Garson', null]]);
  });

  test('one person per line: an e-mail address is found wherever it stands', () => {
    const rows = (text: string) => parseStaffLines(text).map(({ name, title, phone, email }) => [name, title, phone, email]);
    assert.deepEqual(rows('Ayşe Yılmaz, Garson, ayse@ornek.com\nCan Er <can.er@ornek.com>\nelif@ornek.com\tElif Su\tKasa\nUmut, 0532 123 45 67, umut@ornek.com, Aşçı'), [
      ['Ayşe Yılmaz', 'Garson', null, 'ayse@ornek.com'],
      ['Can Er', null, null, 'can.er@ornek.com'],
      ['Elif Su', 'Kasa', null, 'elif@ornek.com'],
      ['Umut', 'Aşçı', '0532 123 45 67', 'umut@ornek.com'],
    ]);
    assert.deepEqual(rows('0532 123 45 67\n\n  '), [['', null, '0532 123 45 67', null]], 'a contact without a name is not lost');
  });

  test('numbers are free, four digits and not the first ones people try', () => {
    for (const code of ['1111', '1234', '4321', '0000', '5678']) assert.ok(isEasyCode(code), code);
    assert.ok(!isEasyCode('4827'));
    assert.ok(isStaffCode('4827') && isStaffCode('482719') && !isStaffCode('482') && !isStaffCode('48a7'));
    const values = [0.1111, 0.1234, 0.4827, 0.9031];
    let i = 0;
    assert.equal(newStaffCode(new Set(['4827']), () => values[i++ % values.length]), '9031');
    const all = new Set(Array.from({ length: 10_000 }, (_, c) => String(c).padStart(4, '0')));
    assert.match(newStaffCode(all, Math.random), /^\d{5}$/);
  });

  test('the screen at the door shows no full surname', () => {
    assert.equal(shortStaffName('Ayşe Nur Yılmaz'), 'Ayşe Nur Y.');
    assert.equal(shortStaffName('Can'), 'Can');
    assert.equal(shortStaffName('Ece ışık'), 'Ece I.');
  });
});
