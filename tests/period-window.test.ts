import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyticsPeriod,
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
  // The period before is as long and stops at the same time of day.
  assert.equal(iso(w.prevStart), '2026-10-23T21:00:00.000Z');
  assert.equal(iso(w.prevEnd), '2026-11-22T14:30:00.000Z');
  assert.equal(w.prevEnd.getTime() - w.prevStart.getTime(), w.end.getTime() - w.start.getTime());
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
  assert.equal(w.prevEnd.getTime() - w.prevStart.getTime(), NOW.getTime() - w.start.getTime());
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
