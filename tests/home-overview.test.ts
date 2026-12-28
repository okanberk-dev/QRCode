import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_SCOPES,
  DASHBOARD_SCOPE_TEXT,
  parseDashboardScope,
  periodTotals,
  platformOpens,
  starBreakdown,
  topPoints,
  type HomeRatingRow,
} from '../src/lib/home-overview';

const row = (over: Partial<HomeRatingRow>): HomeRatingRow => ({
  createdAt: new Date('2026-12-10T10:00:00Z'),
  rating: 5,
  redirected: false,
  platform: null,
  tableNumber: null,
  ...over,
});

test('starBreakdown: five buckets from 5★ to 1★ with whole-percent shares', () => {
  const { total, buckets } = starBreakdown([row({}), row({}), row({ rating: 4 }), row({ rating: 1 }), row({ rating: null }), row({ rating: 0 })]);
  assert.equal(total, 4);
  assert.deepEqual(buckets.map((b) => b.stars), [5, 4, 3, 2, 1]);
  assert.deepEqual(buckets.map((b) => b.count), [2, 1, 0, 0, 1]);
  assert.deepEqual(buckets.map((b) => b.share), [50, 25, 0, 0, 25]);
});

test('starBreakdown: no ratings gives zero shares, not NaN', () => {
  const { total, buckets } = starBreakdown([]);
  assert.equal(total, 0);
  assert.ok(buckets.every((b) => b.share === 0 && b.count === 0));
});

test('topPoints: most ratings first, label normalised, unlabelled kept as its own point', () => {
  const points = topPoints([
    row({ tableNumber: ' Teras ', rating: 4 }),
    row({ tableNumber: 'Teras', rating: 5 }),
    row({ tableNumber: 'Bar', rating: 5 }),
    row({ tableNumber: '', rating: 3 }),
    row({ tableNumber: 'Bar', rating: null }),
  ]);
  assert.deepEqual(points, [
    { label: 'Teras', ratings: 2, avg: 4.5 },
    { label: 'Bar', ratings: 1, avg: 5 },
    { label: null, ratings: 1, avg: 3 },
  ]);
  assert.equal(topPoints([row({ tableNumber: '1' }), row({ tableNumber: '2' })], 1).length, 1);
});

test('platformOpens: only opened pages, share of all of them', () => {
  const { total, items } = platformOpens([
    row({ redirected: true, platform: 'google' }),
    row({ redirected: true, platform: 'Google' }),
    row({ redirected: true, platform: 'yemeksepeti' }),
    row({ redirected: true, platform: null }),
    row({ redirected: false, platform: 'google' }),
  ]);
  assert.equal(total, 3);
  assert.deepEqual(items, [
    { platform: 'google', count: 2, share: 67 },
    { platform: 'yemeksepeti', count: 1, share: 33 },
  ]);
});

test('periodTotals: average over real star ratings; a rating alone is neither a page nor a note', () => {
  const totals = periodTotals([
    row({ rating: 5, redirected: true, platform: 'google' }),
    row({ rating: 2 }),
    row({ rating: null }),
    row({ rating: 2, redirected: true, platform: null }),
  ]);
  assert.deepEqual(totals, { ratings: 4, average: 3, redirects: 1, feedback: 2 });
  assert.deepEqual(periodTotals([]), { ratings: 0, average: null, redirects: 0, feedback: 0 });
});

test('parseDashboardScope: known periods only, thirty days otherwise', () => {
  assert.deepEqual(DASHBOARD_SCOPES.map(parseDashboardScope), ['7d', '30d', '90d', 'ytd']);
  for (const bad of [undefined, null, '', '14d', ['7d'], 7]) assert.equal(parseDashboardScope(bad), '30d');
  for (const scope of DASHBOARD_SCOPES) assert.ok(DASHBOARD_SCOPE_TEXT[scope].tr && DASHBOARD_SCOPE_TEXT[scope].vsEn);
});
