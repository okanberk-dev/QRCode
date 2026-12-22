import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_CATALOG, catalogPlanData } from '../src/lib/plan-catalog';
import { addonModulesMonthlyTry, addonOffersForPlan, MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { basketSummary, buildModuleBasket, yearlySaving, type ModuleBasketInput } from '../src/lib/module-basket';
import { buildModuleOverview, type ModuleOverviewInput } from '../src/lib/module-overview';
import { paynkolayCheckoutAmounts, toPublicPlan, type AdminPlanRow } from '../src/lib/subscription-plans';

/** The basket on the Modüller page (CLAUDE.md §15.2): one payment for everything picked. */

const NOW = new Date('2026-12-22T09:00:00Z');

function planRow(key: 'genel' | 'scale'): AdminPlanRow {
  const { key: _key, matchNames: _names, ...data } = PLAN_CATALOG.find((p) => p.key === key)!;
  return {
    id: key,
    ...catalogPlanData(data),
    discountType: null,
    discountValue: null,
    discountLabelTr: null,
    discountLabelEn: null,
    createdAt: NOW,
    updatedAt: NOW,
  } as AdminPlanRow;
}

const GENEL = planRow('genel');
const FRANCHISE = planRow('scale');
const publicPlan = (row: AdminPlanRow, locale: 'tr' | 'en' = 'tr') => toPublicPlan(row, locale, { checkoutEnabled: true });

function basket(over: Partial<ModuleBasketInput> = {}) {
  return buildModuleBasket({
    plan: publicPlan(GENEL, over.locale ?? 'tr'),
    rows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    running: false,
    afterTrial: true,
    review: false,
    locale: 'tr',
    ...over,
  });
}

test('one business: the total is the picked modules, one link for all of them', () => {
  const b = basket()!;
  assert.equal(b.currency, 'TRY');
  assert.equal(b.extra, 0);
  assert.deepEqual(b.held, []);
  // Google replies are never sold alone.
  assert.ok(!b.items.some((i) => i.key === 'googleReviews'));
  const s = basketSummary(b, ['loyalty', 'pulseAi'], 'monthly', 'tr');
  assert.deepEqual(s.lines.map((l) => [l.id, l.amount]), [['pulseAi', 249], ['loyalty', 299]]);
  assert.equal(s.total, 548);
  assert.equal(s.href, '/api/billing/paynkolay/checkout?planId=genel&cycle=monthly&locale=tr&modules=pulseAi,loyalty');
  assert.equal(basketSummary(b, ['loyalty', 'pulseAi'], 'yearly', 'tr').total, 5480);
  assert.equal(yearlySaving(b, ['loyalty', 'pulseAi'], 'tr'), 548 * 2);
});

test('four businesses: the three Genel does not cover are their own line', () => {
  const b = basket({ ownedBusinesses: 4 })!;
  assert.equal(b.extra, 3);
  assert.equal(b.extraEach, 499);
  assert.equal(b.included, 1);
  const s = basketSummary(b, ['pulseAi'], 'monthly', 'tr');
  assert.deepEqual(s.lines, [
    { id: 'pulseAi', kind: 'module', key: 'pulseAi', amount: 249 },
    { id: 'extra', kind: 'extra', amount: 1497 },
  ]);
  assert.equal(s.total, 1746);
  assert.match(s.href!, /&extra=3&modules=pulseAi$/);
});

test('the total is what the checkout charges, for every selection', () => {
  const offers = addonOffersForPlan({ moduleKeys: GENEL.moduleKeys, modulesManaged: GENEL.modulesManaged, paymentProvider: GENEL.paymentProvider }, MODULE_ADDON_CATALOG);
  for (const owned of [1, 2, 10]) {
    const b = basket({ ownedBusinesses: owned })!;
    for (let mask = 1; mask < 1 << b.items.length; mask++) {
      const picked = b.items.filter((_, i) => mask & (1 << i)).map((i) => i.key);
      const charged = paynkolayCheckoutAmounts(GENEL, b.extra, addonModulesMonthlyTry(offers, picked))!;
      assert.equal(basketSummary(b, picked, 'monthly', 'tr').total, charged.monthlyTry);
      assert.equal(basketSummary(b, picked, 'yearly', 'tr').total, charged.yearlyTry);
    }
  }
});

test('nothing picked on Genel: nothing to pay, also with extra businesses', () => {
  const s = basketSummary(basket({ ownedBusinesses: 4 })!, [], 'monthly', 'tr');
  assert.deepEqual(s, { lines: [], total: 0, changed: true, href: null });
});

test('a running package: the paid modules are picked, the link appears only after a change', () => {
  const b = basket({ held: ['loyalty', 'retired'], ownedBusinesses: 2, paidExtras: 3, running: true, afterTrial: false, cycle: 'yearly' })!;
  assert.deepEqual(b.held, ['loyalty']);
  // Extras already paid for are kept.
  assert.equal(b.extra, 3);
  const now = basketSummary(b, b.held, b.cycle, 'tr');
  assert.equal(now.changed, false);
  assert.equal(now.href, null);
  assert.equal(now.total, 2990 + 3 * 4990);
  const more = basketSummary(b, ['loyalty', 'surveys'], 'yearly', 'tr');
  assert.equal(more.changed, true);
  assert.match(more.href!, /cycle=yearly&locale=tr&extra=3&modules=surveys,loyalty$/);
  assert.ok(basketSummary(b, ['loyalty'], 'monthly', 'tr').href, 'another cycle is a change too');
  assert.equal(basketSummary(b, [], 'yearly', 'tr').href, null, 'dropping everything needs no payment');
});

test('more businesses than Genel covers, or a plan that is not sold by card: no basket', () => {
  assert.equal(basket({ ownedBusinesses: 11 }), null);
  assert.equal(basket({ plan: publicPlan(FRANCHISE) }), null);
  assert.equal(basket({ plan: toPublicPlan(GENEL, 'tr', { checkoutEnabled: false }) }), null);
  assert.equal(basket({ rows: MODULE_ADDON_CATALOG.map((r) => ({ ...r, isActive: false })) }), null);
});

test('English page: dollars when every price has one, otherwise lira for all', () => {
  const usd = basket({ locale: 'en', ownedBusinesses: 2 })!;
  assert.equal(usd.currency, 'USD');
  const s = basketSummary(usd, ['pulseAi'], 'monthly', 'en');
  assert.equal(s.total, 5 + 10);
  const mixed = basket({ locale: 'en', rows: MODULE_ADDON_CATALOG.map((r) => (r.key === 'menu' ? { ...r, priceUsd: null } : r)) })!;
  assert.equal(mixed.currency, 'TRY');
  assert.equal(basketSummary(mixed, ['pulseAi'], 'monthly', 'en').total, 249);
});

test('the review page gets the same selection', () => {
  const b = basket({ review: true })!;
  assert.equal(basketSummary(b, ['menu'], 'yearly', 'tr').href, '/billing/tr/checkout?planId=genel&cycle=yearly&modules=menu');
});

// ── On the overview ─────────────────────────────────────────────────────────

function overviewInput(over: Partial<ModuleOverviewInput>): ModuleOverviewInput {
  return {
    locale: 'tr',
    role: 'owner',
    user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 12 * 86_400_000) },
    subscription: null,
    currentPlan: null,
    plans: [publicPlan(GENEL), publicPlan(FRANCHISE)],
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    review: false,
    now: NOW,
    ...over,
  };
}

const genelSub = (over: object = {}) => ({
  user: { plan: 'monthly', trialEndsAt: null },
  subscription: {
    plan: 'monthly',
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: 'genel',
    billingCycle: 'monthly',
    extraBusinesses: 0,
    addonModules: ['loyalty'],
    ...over,
  },
  currentPlan: { id: 'genel', name: 'Genel', moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay', isActive: true },
});

test('overview: owners on a trial, on Genel and with a card package get a basket', () => {
  const trial = buildModuleOverview(overviewInput({}));
  assert.equal(trial.basket?.planId, 'genel');
  assert.equal(trial.basket?.afterTrial, true);
  assert.equal(trial.basket?.running, false);

  const free = buildModuleOverview(overviewInput({ user: { plan: 'free', trialEndsAt: null } }));
  assert.equal(free.basket?.afterTrial, false);
  assert.equal(free.basket?.running, false);

  const card = buildModuleOverview(overviewInput(genelSub()));
  assert.equal(card.basket?.running, true);
  assert.equal(card.basket?.afterTrial, false);
  assert.deepEqual(card.basket?.held, ['loyalty']);

  // Paid while the trial still runs: the paid period starts at its end.
  const early = buildModuleOverview(
    overviewInput({ ...genelSub(), user: { plan: 'monthly', trialEndsAt: new Date(NOW.getTime() + 3 * 86_400_000) } }),
  );
  assert.equal(early.isTrial, true);
  assert.equal(early.basket?.running, true);
  assert.equal(early.basket?.afterTrial, true);
});

test('overview: nobody else gets one', () => {
  assert.equal(buildModuleOverview(overviewInput({ role: 'team' })).basket, null);
  assert.equal(buildModuleOverview(overviewInput({ role: 'viewer' })).basket, null);
  assert.equal(buildModuleOverview(overviewInput(genelSub({ source: 'manual' }))).basket, null);
  assert.equal(buildModuleOverview(overviewInput(genelSub({ status: 'past_due' }))).basket, null);
  assert.equal(buildModuleOverview(overviewInput({ plans: [publicPlan(FRANCHISE)] })).basket, null);
});

test('overview: nothing to pick for a module already on everywhere, or switched off by an admin', () => {
  const free = buildModuleOverview(
    overviewInput({
      user: { plan: 'free', trialEndsAt: null },
      ownedBusinesses: 2,
      switchCoverage: { total: 2, on: { menu: 2, surveys: 1 } },
    }),
  );
  const keys = free.basket!.items.map((i) => i.key);
  assert.ok(!keys.includes('menu'), 'on in both businesses');
  assert.ok(keys.includes('surveys'), 'on in one: buying turns it on for the other');

  // The trial opens loyalty, but an admin turned it off: paying would not turn it on.
  const on = { pulseAi: 1, aiAnalytics: 1, menu: 1, surveys: 1, externalPlatforms: 1 };
  const trial = buildModuleOverview(overviewInput({ switchCoverage: { total: 1, on } }));
  assert.ok(!trial.basket!.items.some((i) => i.key === 'loyalty'));

  // Paid for and switched off: still there, so it can be dropped.
  const card = buildModuleOverview(overviewInput({ ...genelSub(), switchCoverage: { total: 1, on: {} } }));
  assert.ok(card.basket!.items.some((i) => i.key === 'loyalty'));
});
