import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport,
  checkDistance,
  clockText,
  dayForScan,
  distanceMeters,
  doorState,
  readShiftFlags,
  durationText,
  historyAfterChange,
  historyAfterReturn,
  hoursOn,
  isDayKey,
  isEasyCode,
  isStaffCode,
  lateRanking,
  newStaffCode,
  parseClock,
  parseStaffLines,
  periodRange,
  readHoursHistory,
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
    assert.deepEqual(parseStaffLines('Ayşe Yılmaz, Garson\n\n  Mehmet   Kaya\nayşe yılmaz\nCan;Mutfak'), [
      { name: 'Ayşe Yılmaz', title: 'Garson' },
      { name: 'Mehmet Kaya', title: null },
      { name: 'Can', title: 'Mutfak' },
    ]);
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
