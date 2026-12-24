import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { buildReport, doorState, type DayHours, type HoursSource, type ReportLeave, type WeekHours } from '../src/lib/attendance';
import { readDoorAddress } from '../src/lib/attendance-door-view';
import { buildHours, buildPlanWeeks, buildToday, type PanelShift } from '../src/lib/staff-panel-view';
import type { RequestView } from '../src/lib/staff-request-rules';
import { rangeAfterTap } from '../src/app/personel/_components/RangeCalendar';

// What somebody sees about themselves in the staff panel (CLAUDE.md §69).
// 2026-12-21 is a Monday, Istanbul is UTC+3, no daylight saving.
const TZ = 'Europe/Istanbul';
const at = (day: string, clock: string) => new Date(`${day}T${clock}:00+03:00`);
const DAY: WeekHours = [...Array.from({ length: 6 }, () => ({ start: 540, end: 1080 })), null];

let n = 0;
const stay = (day: string, inAt: Date, outAt: Date | null, over: Partial<PanelShift> = {}): PanelShift => ({
  id: `s${(n += 1)}`, staffId: 'ayse', day, inAt, outAt, flags: [], note: null, editedAt: null, inVia: 'qr', firstInAt: null, firstOutAt: null, ...over,
});

interface Case {
  now: Date;
  shifts?: PanelShift[];
  leaves?: ReportLeave[];
  holidays?: string[];
  days?: [string, DayHours | null][];
  from?: string;
  to?: string;
  startedOn?: string;
}

function report({ now, shifts = [], leaves = [], holidays = [], days = [], from = '2026-12-21', to = '2026-12-27', startedOn = '2026-11-01' }: Case) {
  const person: HoursSource = { hours: null, history: [], days: new Map(days) };
  const [made] = buildReport<PanelShift>({
    staff: [{ id: 'ayse', startedOn, endedOn: null, hours: person }],
    business: { hours: DAY, history: [], holidays }, graceMinutes: 5, shifts, leaves, from, to, now, timeZone: TZ,
  });
  return made;
}

function today(over: Case & { activeDay?: string }) {
  const { now, shifts = [], activeDay = '2026-12-24' } = over;
  const open = [...shifts].reverse().find((shift) => shift.outAt === null) ?? null;
  const cell = report(over).days.find((day) => day.day === activeDay);
  return buildToday({
    state: doorState(open, now, cell?.plan?.end ?? null),
    activeDay,
    report: report(over),
    following: report({ ...over, from: '2026-12-28', to: '2027-01-03' }),
    locale: 'tr',
    now,
    timeZone: TZ,
  });
}

describe('today', () => {
  const kind = (over: Case) => today(over).kind;

  test('says one thing about the day, by what is on record', () => {
    const leave = (as: ReportLeave['kind']): ReportLeave[] => [{ staffId: 'ayse', day: '2026-12-24', kind: as }];
    const [morning, noon, night] = [at('2026-12-24', '08:10'), at('2026-12-24', '12:00'), at('2026-12-24', '21:00')];
    const came = at('2026-12-24', '08:57');
    assert.equal(kind({ now: morning }), 'before');
    assert.equal(kind({ now: noon }), 'started');
    assert.equal(kind({ now: night }), 'missed');
    assert.equal(kind({ now: noon, shifts: [stay('2026-12-24', came, null)] }), 'inside');
    assert.equal(kind({ now: at('2026-12-25', '01:00'), shifts: [stay('2026-12-24', came, null)] }), 'ask', 'long after the shift ended');
    assert.equal(kind({ now: night, shifts: [stay('2026-12-24', came, at('2026-12-24', '18:04'))] }), 'done');
    assert.equal(kind({ now: noon, leaves: leave('leave') }), 'leave');
    assert.equal(kind({ now: noon, leaves: leave('sick') }), 'sick');
    assert.equal(kind({ now: noon, holidays: ['2026-12-24'] }), 'closed');
    assert.equal(kind({ now: noon, days: [['2026-12-24', null]] }), 'free');
    // Somebody who came on a day off is at work, whatever the plan says.
    assert.equal(kind({ now: noon, leaves: leave('leave'), shifts: [stay('2026-12-24', came, null)] }), 'inside');
  });

  test('counts down only in the last hours before the shift', () => {
    assert.equal(today({ now: at('2026-12-24', '05:59') }).startsIn, null);
    assert.equal(today({ now: at('2026-12-24', '06:00') }).startsIn, 180);
    assert.equal(today({ now: at('2026-12-24', '08:59') }).startsIn, 1);
    assert.equal(today({ now: at('2026-12-24', '09:00') }).startsIn, null, 'it has begun');
  });

  test('the line covers the plan and the stay; the open one ends where now is', () => {
    const view = today({ now: at('2026-12-24', '13:30'), shifts: [stay('2026-12-24', at('2026-12-24', '09:00'), null)] });
    assert.deepEqual(view.line, { from: '09:00', to: '18:00', plan: { left: 0, width: 100 }, worked: [{ left: 0, width: 50, open: true }], now: 50 });
    assert.deepEqual([view.since, view.planEnd, view.sinceMs], ['09:00', '18:00', at('2026-12-24', '09:00').getTime()]);
    // Two stays with a break between them.
    const back = today({
      now: at('2026-12-24', '18:00'),
      shifts: [stay('2026-12-24', at('2026-12-24', '09:00'), at('2026-12-24', '12:00')), stay('2026-12-24', at('2026-12-24', '13:30'), null)],
    });
    assert.deepEqual(back.line!.worked.map((part) => [part.left, part.width, part.open]), [[0, 33.3, false], [50, 50, true]]);
    assert.equal(back.worked, '7 sa 30 dk');
  });

  test('the next shifts leave out days off, closed days and days without work', () => {
    const view = today({
      now: at('2026-12-24', '12:00'),
      leaves: [{ staffId: 'ayse', day: '2026-12-25', kind: 'leave' }],
      holidays: ['2026-12-28'],
      days: [['2026-12-29', { start: 720, end: 1260 }]],
    });
    // Friday off, Sunday no work, Monday closed, Tuesday planned for later than usual.
    assert.deepEqual(view.next.map(({ day, hours, daysAway }) => [day, hours, daysAway]), [
      ['2026-12-26', '09:00 – 18:00', 2],
      ['2026-12-29', '12:00 – 21:00', 5],
      ['2026-12-30', '09:00 – 18:00', 6],
    ]);
  });
});

describe('the plan', () => {
  const range = { from: '2026-12-21', to: '2027-01-03' };
  const weeks = (over: Partial<Case> = {}, extra: Partial<Parameters<typeof buildPlanWeeks>[0]> = {}) =>
    buildPlanWeeks({
      report: report({ now: at('2026-12-24', '12:00'), ...range, ...over }),
      range, today: '2026-12-24', locale: 'tr', changed: new Map(), requests: [], canAsk: true, timeZone: TZ, ...extra,
    });

  test('two weeks from Monday to Sunday with their planned time', () => {
    const plan = weeks();
    assert.deepEqual(plan.map((week) => [week.from, week.to, week.days.length, week.planned]), [['2026-12-21', '2026-12-27', 7, '54 sa'], ['2026-12-28', '2027-01-03', 7, '54 sa']]);
    const [monday, , , thursday, , , sunday] = plan[0].days;
    assert.deepEqual([monday.short, monday.number, monday.past, monday.canAsk], ['Pzt', '21', true, false]);
    assert.deepEqual([thursday.today, thursday.hours, thursday.canAsk], [true, '09:00 – 18:00', true]);
    assert.deepEqual([sunday.hours, sunday.away, sunday.place], [null, null, null], 'no work that day, for no other reason');
  });

  test('early, late and night shifts stand at different places of the day', () => {
    const days: [string, DayHours][] = [
      ['2026-12-24', { start: 360, end: 840 }],
      ['2026-12-25', { start: 960, end: 1440 }],
      ['2026-12-26', { start: 1320, end: 360 }],
    ];
    const [early, late, night] = weeks({ days })[0].days.slice(3, 6);
    assert.deepEqual([early.place, early.overnight], [{ left: 0, width: 40 }, false]);
    assert.deepEqual([late.place, late.overnight], [{ left: 50, width: 40 }, false], 'midnight is still the same day');
    assert.equal(night.overnight, true);
    assert.deepEqual(night.place, { left: 80, width: 20 }, 'the bar ends with the day it is drawn in');
  });

  test('days off say why, and are not asked for twice', () => {
    const [week] = weeks(
      { leaves: [{ staffId: 'ayse', day: '2026-12-24', kind: 'sick' }], holidays: ['2026-12-25'] },
      { requests: [{ kind: 'leave', from: '2026-12-26', to: '2026-12-27', status: 'open' }] },
    );
    const [thursday, friday, saturday, sunday] = week.days.slice(3);
    assert.deepEqual([thursday.away, thursday.hours, thursday.canAsk], ['sick', null, false]);
    assert.deepEqual([friday.away, friday.canAsk], ['closed', false]);
    assert.deepEqual([saturday.asked, saturday.hours, saturday.canAsk], ['leave', '09:00 – 18:00', false]);
    assert.equal(sunday.asked, 'leave');
    assert.equal(week.planned, '36 sa', 'Monday to Wednesday and Saturday');
    // Answered or taken back: the day can be asked for again.
    const [again] = weeks({}, { requests: [{ kind: 'leave', from: '2026-12-26', to: '2026-12-26', status: 'declined' }] });
    assert.deepEqual([again.days[5].asked, again.days[5].canAsk], [null, true]);
    assert.ok(weeks({}, { canAsk: false }).every((part) => part.days.every((day) => !day.canAsk)), 'the business takes no requests');
  });

  test('a new day says what it would be otherwise', () => {
    const changed = new Map([['2026-12-25', { start: 540, end: 1080 }], ['2026-12-27', null], ['2026-12-26', { start: 540, end: 1080 }]]);
    const [week] = weeks({ leaves: [{ staffId: 'ayse', day: '2026-12-26', kind: 'leave' }] }, { changed });
    assert.deepEqual(week.days.map((day) => day.changed).slice(3), [null, { usual: '09:00 – 18:00' }, null, { usual: null }], 'a day off is news enough');
  });
});

describe('the hours', () => {
  const request = (over: Partial<RequestView> = {}): RequestView => ({
    id: 'r1', kind: 'time', from: '2026-12-22', to: '2026-12-22', shiftId: null, start: 540, end: 1080, note: null, status: 'open', answer: null, sentOn: '2026-12-23', ...over,
  });
  const hours = (over: Partial<Case> = {}, extra: Partial<Parameters<typeof buildHours>[0]> = {}) =>
    buildHours({
      report: report({ now: at('2026-12-24', '12:00'), from: '2026-12-01', to: '2026-12-31', ...over }),
      today: '2026-12-24', locale: 'tr', requests: [], askFrom: '2026-12-14', timeZone: TZ, ...extra,
    });

  test('the newest day comes first; free days and days to come say nothing', () => {
    const view = hours({
      startedOn: '2026-12-21',
      shifts: [
        stay('2026-12-21', at('2026-12-21', '09:12'), at('2026-12-21', '18:00')),
        stay('2026-12-22', at('2026-12-22', '08:58'), null, { flags: ['no_out'] }),
        stay('2026-12-24', at('2026-12-24', '09:00'), null),
      ],
    });
    assert.deepEqual(view.weeks.map((week) => week.days.map((day) => [day.day, day.state, day.late])), [
      [['2026-12-24', 'inside', 0], ['2026-12-23', 'absent', 0], ['2026-12-22', 'missing_out', 0], ['2026-12-21', 'done', 12]],
    ]);
    assert.deepEqual([view.workedDays, view.lateCount, view.missingOut], [3, 1, 1]);
    const [thursday, , tuesday, monday] = view.weeks[0].days;
    assert.deepEqual([thursday.stays[0].open, tuesday.stays[0].open], [true, false], 'a forgotten way out is not "still at work"');
    assert.deepEqual([monday.first, monday.last, monday.total, monday.stays[0].start, monday.stays[0].end], ['09:12', '18:00', '8 sa 48 dk', 552, 1080]);
  });

  test('a corrected record shows what the door had written', () => {
    const moved = stay('2026-12-22', at('2026-12-22', '09:00'), at('2026-12-22', '18:00'), {
      editedAt: at('2026-12-23', '10:00'), firstInAt: at('2026-12-22', '09:40'), firstOutAt: null, note: 'Telefon evde kalmış',
    });
    const added = stay('2026-12-23', at('2026-12-23', '09:00'), at('2026-12-23', '18:00'), { inVia: 'owner', editedAt: at('2026-12-23', '19:00') });
    const [second, first] = hours({ startedOn: '2026-12-22', shifts: [moved, added] }).weeks[0].days;
    assert.deepEqual([first.corrected, first.stays[0].corrected, first.stays[0].note], [true, { was: '09:40 – ?' }, 'Telefon evde kalmış']);
    assert.deepEqual(second.stays[0].corrected, { was: null }, 'nobody had scanned');
  });

  test('another time is asked for once, in the days that still can be', () => {
    const shifts = ['2026-12-10', '2026-12-21', '2026-12-22'].map((day) => stay(day, at(day, '09:00'), at(day, '18:00')));
    const of = (view: ReturnType<typeof hours>, day: string) => view.weeks.flatMap((week) => week.days).find((one) => one.day === day)!;
    const waiting = hours({ shifts }, { requests: [request()] });
    assert.deepEqual([of(waiting, '2026-12-22').canAsk, of(waiting, '2026-12-22').asked], [false, { id: 'r1', status: 'open', start: 540, end: 1080 }]);
    assert.deepEqual([of(waiting, '2026-12-21').canAsk, of(waiting, '2026-12-10').canAsk], [true, false], 'too long ago');
    assert.equal(of(hours({ shifts }, { requests: [request({ status: 'declined' })] }), '2026-12-22').canAsk, true, 'they may ask again');
    assert.ok(hours({ shifts }, { askFrom: null }).weeks.every((week) => week.days.every((day) => !day.canAsk)), 'the business takes no requests');
    // A day off on the same date is another matter.
    assert.equal(of(hours({ shifts }, { requests: [request({ kind: 'leave', start: null, end: null })] }), '2026-12-22').asked, null);
  });

  test('a shift past midnight is written in minutes of its own day', () => {
    const view = hours({
      startedOn: '2026-12-23',
      days: [['2026-12-23', { start: 1080, end: 120 }]],
      shifts: [stay('2026-12-23', at('2026-12-23', '17:58'), at('2026-12-24', '02:05'))],
    });
    const [night] = view.weeks[0].days;
    assert.deepEqual([night.plan, night.planStart, night.planEnd, night.stays[0].start, night.stays[0].end], ['18:00 – 02:00', 1080, 1560, 1078, 1565]);
  });

  test('nothing on record yet: no weeks, no invented zero days', () => {
    const view = buildHours({ report: null, today: '2026-12-24', locale: 'tr', requests: [], askFrom: null, timeZone: TZ });
    assert.deepEqual([view.weeks, view.workedDays, view.total], [[], 0, '0 dk']);
  });
});

test('choosing days: one tap is a day, a later one everything between, the next starts again', () => {
  const one = rangeAfterTap(null, '2026-12-28');
  assert.deepEqual(one, { from: '2026-12-28', to: '2026-12-28' });
  const more = rangeAfterTap(one, '2026-12-30');
  assert.deepEqual(more, { from: '2026-12-28', to: '2026-12-30' });
  assert.deepEqual(rangeAfterTap(more, '2026-12-31'), { from: '2026-12-31', to: '2026-12-31' });
  assert.deepEqual(rangeAfterTap(one, '2026-12-25'), { from: '2026-12-25', to: '2026-12-25' }, 'an earlier day begins there');
  assert.deepEqual(rangeAfterTap(one, '2026-12-28'), one, 'the same day stays');
});

test('the scanner of the panel follows only codes of a door, and only the path of them', async () => {
  process.env.JWT_SECRET ??= 'test-secret';
  const { doorUrl } = await import('../src/lib/attendance-server');
  const key = 'Ab3dEf6hIj9kLm2nOp5qRs';
  assert.deepEqual(readDoorAddress(doorUrl('kafe-moda', key)), { slug: 'kafe-moda', href: `/mesai/kafe-moda?k=${key}` });
  assert.deepEqual(readDoorAddress('https://www.buaze.com/mesai/kafe-moda?t=abc'), { slug: 'kafe-moda', href: '/mesai/kafe-moda?t=abc' }, 'the code of the tablet');
  // Another host only lends its path: the page that opens is always ours.
  assert.equal(readDoorAddress(`https://kotu.example/mesai/kafe-moda?k=${key}`)?.href, `/mesai/kafe-moda?k=${key}`);
  for (const value of ['', 'merhaba', 'https://www.buaze.com/r/kafe-moda', 'https://www.buaze.com/mesai/kafe-moda', 'https://www.buaze.com/mesai/kafe-moda/konum?s=x&k=y', 'https://www.buaze.com/mesai/../admin?k=1', 'javascript:alert(1)//mesai/a?k=1']) {
    assert.equal(readDoorAddress(value), null, value);
  }
});

test('the app on the home screen opens the staff panel, and the door page inside it', () => {
  for (const locale of ['tr', 'en']) {
    const manifest = JSON.parse(readFileSync(`public/staff-${locale}.webmanifest`, 'utf8'));
    assert.deepEqual([manifest.lang, manifest.scope, manifest.id, manifest.display], [locale, '/', '/personel', 'standalone']);
    assert.ok(manifest.start_url.startsWith('/personel'));
    assert.ok(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable'));
    for (const icon of manifest.icons) assert.ok(existsSync(`public${icon.src}`), icon.src);
  }
});
