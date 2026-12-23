import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  breakMinutes,
  buildReport,
  dayForScan,
  hoursOn,
  overtimeMinutes,
  readDayPlan,
  readShiftTypes,
  usualHoursOn,
  workMinutes,
  type DayHours,
  type HoursSource,
  type OvertimeRule,
  type ReportInput,
  type ReportShift,
  type WeekHours,
} from '../src/lib/attendance';
import { buildPlanView, firstPlannedDay, lastPlannedDay, plannableDays } from '../src/lib/attendance-panel';
import { toDoorPerson } from '../src/lib/attendance-door-view';

// The shift plan and overtime (CLAUDE.md §68). 2026-12-21 is a Monday.
const TZ = 'Europe/Istanbul';
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);
const DAY: WeekHours = [...Array.from({ length: 6 }, () => ({ start: 540, end: 1080 })), null];
const business = { hours: DAY, history: [], holidays: ['2026-12-25'] };
const person = (days: Record<string, DayHours | null>): HoursSource => ({ hours: null, history: [], days: new Map(Object.entries(days)) });

let n = 0;
const shift = (day: string, from: string, to: string | null, outDay = day): ReportShift => ({
  id: `s${(n += 1)}`,
  staffId: 'a',
  day,
  inAt: at(day, from),
  outAt: to === null ? null : at(outDay, to),
});
const report = (over: Partial<ReportInput> & { hours?: HoursSource }) => {
  const { hours, ...input } = over;
  return buildReport({
    staff: [{ id: 'a', startedOn: '2026-11-01', endedOn: null, hours: hours ?? person({}) }],
    business,
    graceMinutes: 5,
    shifts: [],
    leaves: [],
    from: '2026-12-21',
    to: '2026-12-27',
    now: at('2026-12-28', '12:00'),
    timeZone: TZ,
    ...input,
  })[0];
};

describe('the shift plan', () => {
  const evening = { start: 960, end: 0 };
  const hours = person({ '2026-12-22': evening, '2026-12-23': null, '2026-12-25': evening, '2026-12-27': evening });

  test('a planned day comes before the usual hours, a closed day before both', () => {
    assert.deepEqual(hoursOn('2026-12-21', hours, business), { start: 540, end: 1080 });
    assert.deepEqual(hoursOn('2026-12-22', hours, business), evening);
    assert.equal(hoursOn('2026-12-23', hours, business), null, 'planned off');
    assert.equal(hoursOn('2026-12-25', hours, business), null, 'the business is closed');
    assert.deepEqual(hoursOn('2026-12-27', hours, business), evening, 'work on a usual day off');
    assert.deepEqual(usualHoursOn('2026-12-22', hours, business), { start: 540, end: 1080 });
  });

  test('lateness and absence follow the plan', () => {
    const { days, totals } = report({
      hours,
      shifts: [shift('2026-12-21', '08:55', '18:00'), shift('2026-12-22', '16:20', '00:05', '2026-12-23')],
    });
    assert.equal(days[1].late, 20, 'late for the evening shift, not for the morning');
    assert.equal(days[1].early, 0);
    assert.equal(days[2].state, 'off');
    assert.equal(days[3].state, 'absent');
    assert.equal(days[4].state, 'off');
    assert.equal(days[6].state, 'absent', 'planned on Sunday and did not come');
    assert.equal(totals.lateCount, 1);
    assert.equal(totals.absentCount, 3);
  });

  test('a scan after midnight belongs to the evening that was planned', () => {
    const plannedOn = (day: string) => hoursOn(day, person({ '2026-12-22': { start: 1080, end: 180 }, '2026-12-23': null }), business);
    assert.equal(dayForScan(at('2026-12-23', '01:30'), plannedOn, TZ), '2026-12-22');
  });

  test('what is stored is read back or dropped', () => {
    assert.deepEqual(readDayPlan(480, 960), { start: 480, end: 960 });
    assert.equal(readDayPlan(null, null), null);
    for (const [start, end] of [[480, 480], [480, null], [-1, 960], [480, 1440], [480.5, 960]] as [number, number | null][]) {
      assert.equal(readDayPlan(start, end), undefined);
    }
    assert.deepEqual(readShiftTypes([{ name: '  Sabah ', start: 480, end: 960 }, { name: '', start: 1, end: 2 }, { name: 'x', start: 5, end: 5 }, null]), [
      { name: 'Sabah', start: 480, end: 960 },
    ]);
    assert.equal(readShiftTypes(Array.from({ length: 20 }, (_, i) => ({ name: `V${i}`, start: i, end: 900 }))).length, 8);
    assert.deepEqual(readShiftTypes('x'), []);
  });

  test('the plan page: what is set, what is usual, last week, days off, and how far it goes', () => {
    const staff = [
      { id: 'a', name: 'Ayşe', title: null, phone: null, startedOn: '2026-12-23', hours: person({ '2026-12-15': null, '2026-12-24': evening }) },
    ];
    const view = buildPlanView(staff, [{ staffId: 'a', day: '2026-12-26', kind: 'leave' }], business, '2026-12-24', '2026-12-23');
    const [ayse] = view.people;
    assert.deepEqual(view.holidays, ['2026-12-25']);
    assert.deepEqual(ayse.days.map((d) => d.before), [true, true, false, false, false, false, false]);
    assert.deepEqual(ayse.days[3], { day: '2026-12-24', set: [960, 0], usual: [540, 1080], leave: null, before: false });
    assert.equal(ayse.days[5].leave, 'leave');
    assert.equal(ayse.days[6].usual, 'off');
    assert.deepEqual(ayse.lastWeek, [null, 'off', null, null, null, null, null]);
    assert.equal(view.previous, '2026-12-20');
    assert.equal(view.next, '2026-12-28');
    const far = buildPlanView(staff, [], business, lastPlannedDay('2026-12-23'), '2026-12-23');
    assert.equal(far.next, null);
    const early = buildPlanView(staff, [], business, firstPlannedDay('2026-12-23'), '2026-12-23');
    assert.equal(early.previous, null);
    // Every day of every week that can be opened can also be saved.
    assert.deepEqual(plannableDays('2026-12-23'), { from: early.from, to: far.to });
  });

  test('the phone shows next week, without telling a guessed number about a day off', () => {
    const next = report({ hours: person({ '2026-12-29': evening, '2026-12-30': null }), from: '2026-12-28', to: '2027-01-03', now: at('2026-12-27', '12:00'), leaves: [{ staffId: 'a', day: '2026-12-31', kind: 'sick' }] });
    const base = { name: 'Ayşe Y', title: null, state: { kind: 'out' } as const, activeDay: '2026-12-27', report: report({ now: at('2026-12-27', '12:00') }), next, locale: 'tr' as const, timeZone: TZ };
    assert.deepEqual(toDoorPerson({ ...base, proven: true }).next.map((d) => d.note), ['09:00 – 18:00', '16:00 – 00:00', 'Çalışma yok', 'Raporlu', '09:00 – 18:00', '09:00 – 18:00', 'Çalışma yok']);
    assert.equal(toDoorPerson({ ...base, proven: false }).next[3].note, '09:00 – 18:00');
    assert.deepEqual(toDoorPerson({ ...base, next: null, proven: true }).next, []);
  });
});

describe('overtime', () => {
  const rule: OvertimeRule = { weekHours: 45, breaks: true };

  test('breaks follow the law, and a break that was scanned is not taken off twice', () => {
    assert.deepEqual([0, 60, 240, 241, 450, 451, 600].map(breakMinutes), [0, 15, 15, 30, 30, 60, 60]);
    assert.equal(workMinutes(540, 0, rule), 480);
    assert.equal(workMinutes(480, 60, rule), 480, 'an hour outside was the break');
    assert.equal(workMinutes(520, 20, rule), 480, 'twenty minutes outside, forty more');
    assert.equal(workMinutes(540, 0, { ...rule, breaks: false }), 540);
    assert.equal(overtimeMinutes(46 * 60, rule), 60);
    assert.equal(overtimeMinutes(44 * 60, rule), 0);
    assert.equal(overtimeMinutes(90 * 60, { ...rule, weekHours: 0 }), 0);
  });

  const six = ['21', '22', '23', '24', '25', '26'].map((d) => shift(`2026-12-${d}`, '09:00', '18:00'));

  test('nine hours a day for six days are 48 hours of work with the break off', () => {
    assert.equal(report({ shifts: six, overtime: rule }).totals.overtimeMinutes, 3 * 60);
    assert.equal(report({ shifts: six, overtime: { ...rule, breaks: false } }).totals.overtimeMinutes, 9 * 60);
    assert.equal(report({ shifts: six }).totals.overtimeMinutes, 0, 'not asked for');
  });

  test('a week belongs to the month its Sunday is in, with the days before the first', () => {
    // 28 December to 3 January: counted in January, whole.
    const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].map((d) => shift(d, '09:00', '19:00'));
    const now = at('2027-02-01', '12:00');
    const january = report({ shifts: week, overtime: rule, from: '2027-01-01', to: '2027-01-31', now });
    assert.equal(january.totals.overtimeMinutes, 9 * 60);
    assert.equal(january.totals.workedDays, 2, 'the days themselves stay in their own month');
    assert.equal(report({ shifts: week, overtime: rule, from: '2026-12-01', to: '2026-12-31', now }).totals.overtimeMinutes, 0);
  });

  test('time still running counts, a forgotten way out does not', () => {
    const now = at('2026-12-26', '20:00');
    const running = report({ shifts: [...six.slice(0, 5), shift('2026-12-26', '09:00', null)], overtime: rule, now });
    assert.equal(running.totals.overtimeMinutes, 5 * 60, '40 hours and ten more today');
    const forgotten = report({ shifts: [...six.slice(0, 5), shift('2026-12-26', '09:00', null)], overtime: rule });
    assert.equal(forgotten.totals.overtimeMinutes, 0);
  });
});
