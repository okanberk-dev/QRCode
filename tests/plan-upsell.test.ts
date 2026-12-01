import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveModuleLock, type ModuleLockInput } from '../src/lib/plan-upsell';
import type { OfferPlan } from '../src/lib/plan-offer';
import { PLAN_CATALOG } from '../src/lib/plan-catalog';

const PLANS: OfferPlan[] = PLAN_CATALOG.map((c) => ({
  id: c.key,
  name: c.nameTr,
  moduleKeys: [...c.moduleKeys],
  maxBusinesses: c.maxBusinesses,
  sortOrder: c.sortOrder,
  priceMonthly: c.priceUsd,
  tryPrices: {
    monthly: c.priceTry,
    listMonthly: c.priceTry,
    yearlyTotal: c.priceYearlyTry,
    yearlyMonthly: Math.round(c.priceYearlyTry / 12),
  },
  discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 },
}));

function input(over: Partial<ModuleLockInput> = {}): ModuleLockInput {
  return {
    module: 'loyalty',
    enabled: false,
    ownerPlan: null,
    isTrial: false,
    plans: PLANS,
    ownedBusinesses: 1,
    role: 'owner',
    ...over,
  };
}

const starterActive = { id: 'starter', moduleKeys: ['externalPlatforms', 'menu'], modulesManaged: true, status: 'active' };

test('enabled module needs no notice', () => {
  assert.deepEqual(resolveModuleLock(input({ enabled: true })), { kind: 'none' });
});

test('owner on a smaller plan is offered the cheapest plan with the module', () => {
  const lock = resolveModuleLock(input({ ownerPlan: starterActive }));
  assert.equal(lock.kind, 'upgrade');
  if (lock.kind !== 'upgrade') return;
  assert.equal(lock.planId, 'growth');
  assert.equal(lock.planName, 'Büyüme');
  assert.match(lock.price, /999/);
});

test('Google review management points to the chain plan', () => {
  const lock = resolveModuleLock(input({ module: 'googleReviews', ownerPlan: starterActive }));
  assert.equal(lock.kind === 'upgrade' && lock.planId, 'scale');
});

test('the plan must cover the businesses the owner already has', () => {
  const lock = resolveModuleLock(input({ ownedBusinesses: 5 }));
  assert.equal(lock.kind === 'upgrade' && lock.planId, 'scale');
});

test('trial owner is offered a plan even without a subscription', () => {
  const lock = resolveModuleLock(input({ isTrial: true }));
  assert.equal(lock.kind === 'upgrade' && lock.planId, 'growth');
});

test('current paid plan already has the module: the switch was turned off by hand', () => {
  const lock = resolveModuleLock(
    input({ ownerPlan: { id: 'growth', moduleKeys: ['loyalty'], modulesManaged: true, status: 'active' } }),
  );
  assert.deepEqual(lock, { kind: 'contact' });
});

test('an expired plan does not count as including the module', () => {
  const lock = resolveModuleLock(
    input({ ownerPlan: { id: 'growth', moduleKeys: ['loyalty'], modulesManaged: true, status: 'expired' } }),
  );
  assert.equal(lock.kind, 'upgrade');
});

test('the cheapest plan is the legacy plan the owner already pays for: contact', () => {
  const lock = resolveModuleLock(
    input({ ownerPlan: { id: 'growth', moduleKeys: [], modulesManaged: false, status: 'active' } }),
  );
  assert.deepEqual(lock, { kind: 'contact' });
});

test('no plan has the module: contact', () => {
  assert.deepEqual(resolveModuleLock(input({ module: 'unknownModule' })), { kind: 'contact' });
  assert.deepEqual(resolveModuleLock(input({ plans: [] })), { kind: 'contact' });
});

test('team members are told to ask the owner, with the plan name when one unlocks it', () => {
  assert.deepEqual(resolveModuleLock(input({ role: 'team' })), { kind: 'ask_owner', planName: 'Büyüme' });
  assert.deepEqual(resolveModuleLock(input({ role: 'team', plans: [] })), { kind: 'ask_owner', planName: null });
});

test('viewers see no notice', () => {
  assert.deepEqual(resolveModuleLock(input({ role: 'viewer' })), { kind: 'hidden' });
});

test('price follows the locale when the plan has no TRY price', () => {
  const usdPlans = PLANS.map((p) => ({ ...p, tryPrices: null }));
  const lock = resolveModuleLock(input({ plans: usdPlans, locale: 'en' }));
  assert.equal(lock.kind === 'upgrade' && lock.price, '$20');
});
