import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyticsPeriod,
  analyticsRange,
  customWindow,
  dayKeyInZone,
  lastDaysWindow,
  yearToDateWindow,
  zonedDayStart,
} from '../src/lib/period-window';
import { buildVolumeSeries } from '../src/lib/volume-series';

const TZ = 'Europe/Istanbul';
const NOW = new Date('2026-12-22T14:30:00Z'); // 17:30 in Istanbul
const iso = (d: Date) => d.toISOString();

test('a day starts at local midnight, also across a clock change', () => {
  assert.equal(iso(zonedDayStart('2026-12-22', TZ)), '2026-12-21T21:00:00.000Z');
  // Berlin moves its clocks on 29 March 2026.
  assert.equal(iso(zonedDayStart('2026-03-29', 'Europe/Berlin')), '2026-03-28T23:00:00.000Z');
  assert.equal(iso(zonedDayStart('2026-03-30', 'Europe/Berlin')), '2026-03-29T22:00:00.000Z');
  assert.equal(iso(zonedDayStart('2026-07-01', 'America/New_York')), '2026-07-01T04:00:00.000Z');
});

test('the last 30 days are 30 calendar days, today included', () => {
  const w = lastDaysWindow(30, NOW, TZ);
  assert.equal(dayKeyInZone(w.start, TZ), '2026-11-23');
  assert.equal(iso(w.start), '2026-11-22T21:00:00.000Z');
  assert.equal(iso(w.end), iso(NOW));
  assert.equal(w.days, 30);
  // The period before is 30 whole days, up to the moment this one starts.
  assert.equal(iso(w.prevStart), '2026-10-23T21:00:00.000Z');
  assert.equal(iso(w.prevEnd), '2026-11-22T20:59:59.999Z');
});

test('the period before equals the same days picked in the calendar, at any time of day', () => {
  // Checked live on 28 December 2026 at noon: "last 90 days" said 174 for the
  // period before, the calendar 179 for the same days (five ratings came in
  // on the afternoon of 29 September).
  const cases: Array<[number, string, string]> = [
    [90, '2026-07-02', '2026-09-29'],
    [30, '2026-10-30', '2026-11-28'],
    [7, '2026-12-15', '2026-12-21'],
    [1, '2026-12-27', '2026-12-27'],
  ];
  const moments = [
    '2026-12-27T21:00:00.000Z', // first moment of the day in Istanbul
    '2026-12-28T09:00:00.000Z', // noon
    '2026-12-28T20:59:59.999Z', // last moment of the day
  ];
  for (const [days, first, last] of cases) {
    const picked = customWindow(first, last, TZ);
    assert.ok(picked);
    for (const moment of moments) {
      const w = lastDaysWindow(days, new Date(moment), TZ);
      assert.equal(iso(w.prevStart), iso(picked.start), `${days} days at ${moment}`);
      assert.equal(iso(w.prevEnd), iso(picked.end), `${days} days at ${moment}`);
      assert.equal(w.prevEnd.getTime() + 1, w.start.getTime());
    }
  }
});

test('a rating at midnight belongs to one period only', () => {
  const w = lastDaysWindow(7, new Date('2026-12-28T09:00:00Z'), TZ);
  const midnight = new Date('2026-12-21T21:00:00.000Z'); // 22 December, 00:00 in Istanbul
  const inside = (at: Date, from: Date, to: Date) => at >= from && at <= to;
  assert.equal(inside(midnight, w.start, w.end), true);
  assert.equal(inside(midnight, w.prevStart, w.prevEnd), false);
  const before = new Date(midnight.getTime() - 1);
  assert.equal(inside(before, w.start, w.end), false);
  assert.equal(inside(before, w.prevStart, w.prevEnd), true);
});

test('a single day is compared with the whole day before, also across a clock change', () => {
  const day = customWindow('2026-12-28', '2026-12-28', TZ);
  assert.ok(day);
  assert.equal(iso(day.prevStart), '2026-12-26T21:00:00.000Z');
  assert.equal(iso(day.prevEnd), '2026-12-27T20:59:59.999Z');
  // Berlin: 29 March 2026 has 23 hours.
  const after = customWindow('2026-03-30', '2026-03-30', 'Europe/Berlin');
  assert.ok(after);
  assert.equal(iso(after.prevStart), '2026-03-28T23:00:00.000Z');
  assert.equal(iso(after.prevEnd), '2026-03-29T21:59:59.999Z');
});

test('late in the evening the day is the business day, not the UTC day', () => {
  const lateNight = new Date('2026-12-21T22:15:00Z'); // 01:15 on the 22nd in Istanbul
  assert.equal(dayKeyInZone(lastDaysWindow(1, lateNight, TZ).start, TZ), '2026-12-22');
});

test('every rating of the period lands in a bar: total = sum of the days', () => {
  const w = lastDaysWindow(30, NOW, TZ);
  const rows = Array.from({ length: 900 }, (_, i) => ({
    createdAt: new Date(NOW.getTime() - i * 53 * 60_000),
    rating: (i % 5) + 1,
    redirected: i % 3 === 0,
    platform: i % 2 === 0 ? 'google' : null,
  })).filter((r) => r.createdAt >= w.start && r.createdAt <= w.end);
  const points = buildVolumeSeries(rows, { windowDays: w.days, end: w.end, timeZone: TZ, locale: 'tr' });
  assert.equal(points.length, 30);
  assert.equal(points.reduce((n, p) => n + p.total, 0), rows.length);
  // The rolling window this replaces kept part of a 31st day that no bar shows.
  const rolling = new Date(NOW.getTime() - 30 * 86_400_000);
  assert.ok(rolling < w.start);
});

test('a custom period includes both days and rejects what is not one', () => {
  const w = customWindow('2026-10-20', '2026-11-05', TZ);
  assert.ok(w);
  assert.equal(w.days, 17);
  assert.equal(iso(w.start), '2026-10-19T21:00:00.000Z');
  assert.equal(iso(w.end), '2026-11-05T20:59:59.999Z');
  assert.equal(iso(w.prevEnd), '2026-10-19T20:59:59.999Z');
  assert.equal(customWindow('2026-11-05', '2026-11-05', TZ)?.days, 1);
  assert.equal(customWindow('2026-11-06', '2026-11-05', TZ), null);
  assert.equal(customWindow('2026-02-30', '2026-03-05', TZ), null);
  assert.equal(customWindow('2024-01-01', '2026-01-01', TZ), null);
  assert.equal(customWindow('', '2026-01-01', TZ), null);
  assert.equal(customWindow('2026-01-01T00:00', '2026-01-02', TZ), null);
});

test('this year is compared with the same part of last year', () => {
  const w = yearToDateWindow(NOW, TZ);
  assert.equal(iso(w.start), '2025-12-31T21:00:00.000Z');
  assert.equal(iso(w.prevStart), '2024-12-31T21:00:00.000Z');
  assert.equal(w.days, 356);
  // 356 whole days, like the days counted this year.
  assert.equal(iso(w.prevEnd), '2025-12-22T20:59:59.999Z');
});

test('the analytics address falls back to 30 days', () => {
  assert.equal(analyticsPeriod({}, NOW, TZ).range, '30d');
  assert.equal(analyticsPeriod({ range: 'toString' }, NOW, TZ).range, '30d');
  assert.equal(analyticsPeriod({ range: '1y' }, NOW, TZ).days, 365);
  assert.equal(analyticsPeriod({ range: 'custom', customStart: 'x' }, NOW, TZ).range, '30d');
  const custom = analyticsPeriod({ range: 'custom', customStart: '2026-12-01', customEnd: '2026-12-07' }, NOW, TZ);
  assert.equal(custom.range, 'custom');
  assert.equal(custom.days, 7);
});

test('the period buttons name the range that is counted', () => {
  // Reversed, half and too long ranges fall back to 30 days in both places.
  for (const [customStart, customEnd] of [
    ['2026-12-20', '2026-12-01'],
    ['2026-12-01', null],
    ['2026-02-30', '2026-03-02'],
    ['2024-01-01', '2026-01-01'],
  ]) {
    const params = { range: 'custom', customStart, customEnd };
    assert.equal(analyticsRange(params), '30d');
    assert.equal(analyticsPeriod(params, NOW, TZ).range, '30d');
  }
  assert.equal(analyticsRange({ range: 'custom', customStart: '2026-12-01', customEnd: '2026-12-01' }), 'custom');
  assert.equal(analyticsRange({ range: '90d' }), '90d');
  assert.equal(analyticsRange({}), '30d');
});
