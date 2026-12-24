import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basketSummary, buildModuleBasket, yearlyFreeMonths, type ModuleBasketInput } from '../src/lib/module-basket';
import { buildModuleOverview, type ModuleOverviewInput } from '../src/lib/module-overview';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { paynkolayCheckoutAmounts, toPublicPlan } from '../src/lib/subscription-plans';
import { planRow, salePlans } from './fixtures/sale-plans';

/** The plan choice in the panel (CLAUDE.md §15.2): the paid plans, priced for all businesses. */

const NOW = new Date('2026-12-24T09:00:00Z');

function basket(over: Partial<ModuleBasketInput> = {}) {
  return buildModuleBasket({
    plans: salePlans(over.locale ?? 'tr'),
    ownedBusinesses: 1,
    running: false,
    afterTrial: true,
    review: false,
    locale: 'tr',
    ...over,
  });
}

test('two plans to choose from, cheapest first, with what each opens', () => {
  const b = basket()!;
  assert.deepEqual(b.options.map((o) => [o.planName, o.planMonthly, o.planYearly]), [
    ['Standart', 600, 6000],
    ['Premium', 900, 9000],
  ]);
  assert.deepEqual(b.options[0].modules, ['menu', 'surveys', 'externalPlatforms', 'attendance']);
  assert.ok(b.options[1].modules.includes('loyalty') && !b.options[1].modules.includes('googleReviews'));
  assert.equal(b.currency, 'TRY');
  assert.equal(b.currentPlanId, null);
  const s = basketSummary(b, 'standard', 'monthly', 'tr');
  assert.deepEqual(s.lines, [{ kind: 'plan', amount: 600 }]);
  assert.equal(s.href, '/api/billing/paynkolay/checkout?planId=standard&cycle=monthly&locale=tr');
  assert.equal(b.options[0].description, salePlans('tr')[0].description);
});

test('the suggested plan follows what the owner uses', () => {
  assert.equal(basket()!.suggestedPlanId, 'standard');
  assert.equal(basket({ usedModules: ['menu', 'attendance'] })!.suggestedPlanId, 'standard');
  for (const m of ['loyalty', 'pulseAi', 'aiAnalytics']) assert.equal(basket({ usedModules: [m] })!.suggestedPlanId, 'premium', m);
});

test('four businesses: the three beyond the plan are their own line', () => {
  const b = basket({ ownedBusinesses: 4 })!;
  assert.equal(b.businesses, 4);
  const s = basketSummary(b, 'standard', 'monthly', 'tr');
  assert.deepEqual(s.lines, [
    { kind: 'plan', amount: 600 },
    { kind: 'extra', amount: 1500 },
  ]);
  assert.equal(s.total, 2100);
  assert.match(s.href!, /planId=standard&cycle=monthly&locale=tr&extra=3$/);
});

test('the total is what the checkout charges', () => {
  for (const owned of [1, 2, 10]) {
    const b = basket({ ownedBusinesses: owned })!;
    for (const key of ['standard', 'premium'] as const) {
      const charged = paynkolayCheckoutAmounts(planRow(key), owned - 1)!;
      assert.equal(basketSummary(b, key, 'monthly', 'tr').total, charged.monthlyTry);
      assert.equal(basketSummary(b, key, 'yearly', 'tr').total, charged.yearlyTry);
    }
  }
});

test('a running plan: marked as the current one, a link only after a change', () => {
  const b = basket({ currentPlanId: 'standard', paidExtras: 3, ownedBusinesses: 2, usedModules: ['loyalty'], running: true, afterTrial: false, cycle: 'yearly' })!;
  assert.equal(b.currentPlanId, 'standard');
  assert.equal(b.suggestedPlanId, 'standard');
  assert.equal(b.businesses, 4, 'extras already paid for are kept');
  const now = basketSummary(b, 'standard', 'yearly', 'tr');
  assert.equal(now.changed, false);
  assert.equal(now.href, null);
  assert.ok(basketSummary(b, 'premium', 'yearly', 'tr').href);
  assert.ok(basketSummary(b, 'standard', 'monthly', 'tr').href, 'another cycle is a change too');
});

test('what a plan would turn off', () => {
  const b = basket({ modulesOn: ['menu', 'loyalty', 'attendance'] })!;
  assert.deepEqual(b.options.map((o) => o.turnsOff), [['loyalty'], []]);
});

test('a year for the price of ten months, said only when it holds for every plan', () => {
  assert.equal(yearlyFreeMonths(basket({ ownedBusinesses: 3 })!, 'tr'), 2);
  const [standard, premium] = salePlans('tr');
  const dearer = { ...premium, checkout: { ...premium.checkout!, yearlyTry: 9900 } };
  assert.equal(yearlyFreeMonths(basket({ plans: [standard, dearer] })!, 'tr'), null);
});

test('nothing to pay by card: no basket', () => {
  assert.equal(basket({ ownedBusinesses: 11 }), null);
  assert.equal(basket({ plans: salePlans('tr').filter((p) => p.contactSales) }), null);
  assert.equal(basket({ plans: [toPublicPlan(planRow('standard'), 'tr', { checkoutEnabled: false })] }), null);
});

test('English page: dollars when every plan has them, otherwise lira for all', () => {
  const usd = basket({ locale: 'en', ownedBusinesses: 2 })!;
  assert.equal(usd.currency, 'USD');
  // Two businesses: the card is charged the lira prices, whatever the dollars say.
  assert.deepEqual(usd.options.map((o) => o.lira), [{ monthly: 1100, yearly: 11000 }, { monthly: 1400, yearly: 14000 }]);
  assert.equal(basket({ ownedBusinesses: 2 })!.options[0].lira, null);
  assert.equal(basketSummary(usd, 'standard', 'monthly', 'en').total, 12 + 10);
  assert.equal(basketSummary(usd, 'premium', 'yearly', 'en').total, 180 + 100);
  const [standard, premium] = salePlans('en');
  const mixed = basket({ locale: 'en', plans: [standard, { ...premium, priceMonthly: 0, discount: { ...premium.discount, discountedMonthly: 0 } }] });
  assert.equal(mixed?.currency, 'TRY');
});

test('the review page gets the same choice', () => {
  assert.equal(basketSummary(basket({ review: true })!, 'premium', 'yearly', 'tr').href, '/billing/tr/checkout?planId=premium&cycle=yearly');
});

// ── On the overview ─────────────────────────────────────────────────────────

function overviewInput(over: Partial<ModuleOverviewInput>): ModuleOverviewInput {
  return {
    locale: 'tr',
    role: 'owner',
    user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 12 * 86_400_000) },
    subscription: null,
    currentPlan: null,
    plans: salePlans('tr'),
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
  currentPlan: { id: 'genel', name: 'Genel', priceTry: 0, moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay' },
});

test('overview: owners on a trial, on free use and with a card plan get a basket', () => {
  const trial = buildModuleOverview(overviewInput({ usedModules: ['pulseAi'] }));
  assert.equal(trial.basket?.suggestedPlanId, 'premium');
  assert.equal(trial.basket?.afterTrial, true);
  assert.equal(trial.basket?.running, false);

  const free = buildModuleOverview(overviewInput({ user: { plan: 'free', trialEndsAt: null } }));
  assert.equal(free.basket?.suggestedPlanId, 'standard');
  assert.equal(free.basket?.afterTrial, false);

  // A Genel subscriber who bought the loyalty card: Premium keeps it, Standart does not.
  const card = buildModuleOverview(overviewInput({ ...genelSub(), switchCoverage: { total: 1, on: { loyalty: 1, attendance: 1 } } }));
  assert.equal(card.basket?.running, true);
  assert.equal(card.basket?.currentPlanId, null, 'their own plan is off sale');
  assert.equal(card.basket?.suggestedPlanId, 'premium');
  assert.deepEqual(card.basket?.options.map((o) => o.turnsOff), [['loyalty'], []]);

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
  assert.equal(buildModuleOverview(overviewInput({ plans: salePlans('tr').filter((p) => p.contactSales) })).basket, null);
});
