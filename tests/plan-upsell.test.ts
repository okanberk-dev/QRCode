import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveModuleLock, type ModuleLockInput } from '../src/lib/plan-upsell';
import type { OfferPlan } from '../src/lib/plan-offer';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';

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
  contactSales: c.contactSales,
  extraBusiness:
    c.maxExtraBusinesses != null
      ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
      : null,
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

test('Google review management: only Franchise has it, so a meeting instead of a price', () => {
  const lock = resolveModuleLock(input({ module: 'googleReviews', ownerPlan: starterActive }));
  assert.deepEqual(lock, { kind: 'meeting', planName: 'Franchise' });
  assert.deepEqual(resolveModuleLock(input({ module: 'googleReviews', role: 'team' })), {
    kind: 'ask_owner',
    planName: 'Franchise',
  });
});

test('per-business price: the plan covers the businesses the owner already has', () => {
  const lock = resolveModuleLock(input({ ownedBusinesses: 5 }));
  assert.equal(lock.kind === 'upgrade' && lock.planId, 'growth');
  // 5 businesses × 999 TL.
  assert.match(lock.kind === 'upgrade' ? lock.price : '', /4\.995/);
});

test('more businesses than a card plan covers: Franchise meeting', () => {
  const lock = resolveModuleLock(input({ ownedBusinesses: 11 }));
  assert.deepEqual(lock, { kind: 'meeting', planName: 'Franchise' });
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

// ── Add-on modules (CLAUDE.md §5.2, §15.2) ───────────────────────────────────

const loyaltyAddon = {
  key: 'loyalty',
  monthlyTry: 299,
  monthlyUsd: 6,
  href: '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&modules=loyalty',
};

test('owner with a card-paid package is offered the add-on first, the bigger plan second', () => {
  const lock = resolveModuleLock(input({ ownerPlan: starterActive, addonOffers: [loyaltyAddon] }));
  assert.equal(lock.kind, 'add_module');
  if (lock.kind !== 'add_module') return;
  assert.equal(lock.href, loyaltyAddon.href);
  assert.match(lock.price, /299/);
  assert.equal(lock.planName, 'Büyüme');
  assert.match(lock.planPrice ?? '', /999/);
});

test('the add-on price follows the locale (USD on the English panel when it has one)', () => {
  const lock = resolveModuleLock(input({ ownerPlan: starterActive, addonOffers: [loyaltyAddon], locale: 'en' }));
  assert.equal(lock.kind === 'add_module' && lock.price, '$6');
  const tlOnly = resolveModuleLock(
    input({ ownerPlan: starterActive, addonOffers: [{ ...loyaltyAddon, monthlyUsd: null }], locale: 'en' }),
  );
  assert.match(tlOnly.kind === 'add_module' ? tlOnly.price : '', /299/);
});

test('an offer for another module does not change the answer', () => {
  const lock = resolveModuleLock(
    input({ ownerPlan: starterActive, addonOffers: [{ ...loyaltyAddon, key: 'surveys' }] }),
  );
  assert.equal(lock.kind, 'upgrade');
});

test('an add-on with no price or link is ignored', () => {
  for (const bad of [{ ...loyaltyAddon, monthlyTry: 0 }, { ...loyaltyAddon, href: '' }]) {
    assert.equal(resolveModuleLock(input({ ownerPlan: starterActive, addonOffers: [bad] })).kind, 'upgrade');
  }
});

test('team members still ask the owner, even when the owner could buy the add-on', () => {
  assert.deepEqual(resolveModuleLock(input({ role: 'team', ownerPlan: starterActive, addonOffers: [loyaltyAddon] })), {
    kind: 'ask_owner',
    planName: 'Büyüme',
  });
});

test('an add-on the owner already pays for counts as included: the switch was turned off by hand', () => {
  const lock = resolveModuleLock(
    input({ ownerPlan: starterActive, activeAddons: ['loyalty'], addonOffers: [loyaltyAddon] }),
  );
  assert.deepEqual(lock, { kind: 'contact' });
});

test('add-on without a bigger plan to name', () => {
  const lock = resolveModuleLock(input({ ownerPlan: starterActive, addonOffers: [loyaltyAddon], plans: [] }));
  assert.equal(lock.kind, 'add_module');
  if (lock.kind !== 'add_module') return;
  assert.equal(lock.planName, null);
  assert.equal(lock.planPrice, null);
});
