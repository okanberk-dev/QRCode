import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLapseChecker, isLapseAllowedPath } from '../src/lib/plan-lapse-gate';

const NOW = new Date('2026-12-01T10:00:00Z');
const past = new Date('2026-11-30T10:00:00Z');
const future = new Date('2026-12-10T10:00:00Z');

test('allowed paths keep a lapsed owner able to pay, sign out and export', () => {
  for (const p of ['/api/billing/paynkolay/checkout', '/api/billing/summary', '/api/auth/me', '/api/account/export', '/billing/tr/checkout', '/api/team/accept-invite']) {
    assert.equal(isLapseAllowedPath(p), true, p);
  }
  for (const p of ['/api/feedback/abc/suggest-reply', '/api/feedback/abc/reply', '/api/restaurants', '/l/kafe/k/tok', '/api/billingx', '/api/authority']) {
    assert.equal(isLapseAllowedPath(p), false, p);
  }
});

test('owner lapse follows the owner plan; team members follow the workspace owner', async () => {
  let ownerCalls = 0;
  const check = createLapseChecker({
    ownerState: async (id) => {
      ownerCalls++;
      if (id === 'expired-trial') return { plan: 'trial', trialEndsAt: past };
      if (id === 'active-trial') return { plan: 'trial', trialEndsAt: future };
      if (id === 'expired-paid') return { plan: 'expired', trialEndsAt: null };
      return { plan: 'monthly', trialEndsAt: null };
    },
    memberOwnerState: async (email) => (email === 'm@lapsed.co' ? { plan: 'expired', trialEndsAt: null } : null),
    now: () => NOW,
  });
  assert.equal(await check('expired-trial', 'restaurant_owner', null), true);
  assert.equal(await check('active-trial', 'restaurant_owner', null), false);
  assert.equal(await check('expired-paid', 'restaurant_owner', null), true);
  assert.equal(await check('paying', 'restaurant_owner', null), false);
  assert.equal(await check('member-1', 'team_member', 'm@lapsed.co'), true);
  assert.equal(await check('member-2', 'team_member', 'x@other.co'), false);
  const before = ownerCalls;
  await check('paying', 'restaurant_owner', null);
  assert.equal(ownerCalls, before, 'second call within the TTL is cached');
});

test('a database error fails open', async () => {
  const check = createLapseChecker({
    ownerState: async () => {
      throw new Error('db down');
    },
    memberOwnerState: async () => null,
    now: () => NOW,
  });
  assert.equal(await check('u', 'restaurant_owner', null), false);
});
