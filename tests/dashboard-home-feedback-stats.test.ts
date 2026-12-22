import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapHomeFeedbackStats,
  type HomeFeedbackStatsRow,
} from '../src/app/[locale]/dashboard/_lib/home-feedback-stats';

// The owner home reads four small counts in one raw statement. These tests
// pin which column feeds which number on the page.

test('maps every column of the raw stats row to its page value', () => {
  const checkedAt = new Date('2026-11-20T04:12:00.000Z');
  const row: HomeFeedbackStatsRow = {
    unreplied_count: BigInt(23),
    churned_customers: BigInt(3),
    activation_qr_count: BigInt(2),
    google_failing_check_at: checkedAt,
  };
  assert.deepEqual(mapHomeFeedbackStats(row), {
    unrepliedCount: 23,
    churnedCustomers: 3,
    activationQrCount: 2,
    googleFailingCheckAt: checkedAt,
  });
});

test('BigInt counts become plain numbers (same type the Prisma counts returned)', () => {
  const stats = mapHomeFeedbackStats({
    unreplied_count: BigInt(4),
    churned_customers: BigInt(0),
    activation_qr_count: BigInt(0),
    google_failing_check_at: null,
  });
  for (const value of [stats.unrepliedCount, stats.churnedCustomers, stats.activationQrCount]) {
    assert.equal(typeof value, 'number');
  }
  // No failing Google check → that task stays off the page.
  assert.equal(stats.googleFailingCheckAt, null);
});

test('number and null column values are accepted as well', () => {
  assert.deepEqual(
    mapHomeFeedbackStats({ unreplied_count: 1, churned_customers: 6, activation_qr_count: null, google_failing_check_at: null }),
    { unrepliedCount: 1, churnedCustomers: 6, activationQrCount: 0, googleFailingCheckAt: null },
  );
});

test('no row (no business in scope) gives the empty-scope values', () => {
  assert.deepEqual(mapHomeFeedbackStats(undefined), {
    unrepliedCount: 0,
    churnedCustomers: 0,
    activationQrCount: 0,
    googleFailingCheckAt: null,
  });
});
