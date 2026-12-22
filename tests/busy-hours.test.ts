import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBusyHours, busyLevel, hourBlocks, zonedDayHour } from '../src/lib/busy-hours';

const TZ = 'Europe/Istanbul';
/** 21 December 2026 is a Monday; Istanbul is UTC+3. */
const at = (day: number, hour: number) => new Date(Date.UTC(2026, 11, 21 + day, hour - 3, 20));

test('day and hour are read in the business time zone', () => {
  const read = zonedDayHour(TZ);
  assert.deepEqual(read(new Date('2026-12-20T22:30:00Z')), { day: 0, hour: 1 }); // Monday 01:30
  assert.deepEqual(read(new Date('2026-12-26T09:00:00Z')), { day: 5, hour: 12 });
});

test('grid, day totals, hour totals and the peak come from one count', () => {
  const dates = [at(0, 12), at(0, 12), at(0, 13), at(5, 20), at(5, 20), at(5, 20), at(6, 20)];
  const busy = buildBusyHours(dates, TZ);
  assert.equal(busy.total, 7);
  assert.equal(busy.matrix[0][12], 2);
  assert.deepEqual(busy.dayTotals, [3, 0, 0, 0, 0, 3, 1]);
  assert.equal(busy.hourTotals[20], 4);
  assert.deepEqual(busy.peak, { day: 5, hour: 20, count: 3 });
  assert.equal(busy.dayTotals.reduce((a, b) => a + b, 0), busy.hourTotals.reduce((a, b) => a + b, 0));
});

test('empty hours at both ends are left out, but at least twelve are drawn', () => {
  const lunch = buildBusyHours([at(1, 12), at(1, 13)], TZ);
  assert.equal(lunch.toHour - lunch.fromHour + 1, 12);
  assert.ok(lunch.fromHour <= 12 && lunch.toHour >= 13);
  const early = buildBusyHours([at(1, 0)], TZ);
  assert.deepEqual([early.fromHour, early.toHour], [0, 11]);
  const late = buildBusyHours([at(1, 23)], TZ);
  assert.deepEqual([late.fromHour, late.toHour], [12, 23]);
  const long = buildBusyHours([at(1, 7), at(2, 23)], TZ);
  assert.deepEqual([long.fromHour, long.toHour], [7, 23]);
  const none = buildBusyHours([], TZ);
  assert.equal(none.peak, null);
  assert.equal(none.toHour - none.fromHour + 1, 12);
});

test('shades grow with the count and the fullest hour is the darkest', () => {
  assert.equal(busyLevel(0, 8), 0);
  assert.equal(busyLevel(1, 8), 1);
  assert.equal(busyLevel(3, 8), 2);
  assert.equal(busyLevel(6, 8), 3);
  assert.equal(busyLevel(8, 8), 4);
  assert.equal(busyLevel(1, 1), 4);
});

test('the phone rows keep every rating of the drawn hours', () => {
  const busy = buildBusyHours([at(0, 9), at(0, 10), at(3, 21), at(3, 22), at(3, 22)], TZ);
  const blocks = hourBlocks(busy);
  assert.equal(blocks[0].from % 2, 0);
  assert.equal(blocks.flatMap((b) => b.counts).reduce((a, b) => a + b, 0), busy.total);
  const evening = blocks.find((b) => b.from === 22);
  assert.equal(evening?.counts[3], 2);
});
