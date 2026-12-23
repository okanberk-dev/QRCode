import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODULE_ADDON_CATALOG,
  addonModulesMonthlyTry,
  addonOffersForPlan,
  addonYearlyPrice,
  clampAddonModules,
  moduleAddonPrices,
  parseAddonModulesParam,
  sameAddonModules,
  type ModuleAddonRow,
} from '../src/lib/module-addons';
import { paynkolayCheckoutHref } from '../src/lib/billing/checkout-href';
import { buildAddonsPayload } from '../src/lib/billing/addon-offers';
import { ownerModuleKeys } from '../src/lib/plan-modules';
import { paynkolayCheckoutAmounts, type AdminPlanRow } from '../src/lib/subscription-plans';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { carriedAddons, carriedAddonsTry, readSummaryAddons } from '../src/components/dashboard/billing/billing-addons';
import { checkoutTryWithExtras } from '../src/components/dashboard/billing/plan-extras';

const starter = { moduleKeys: ['externalPlatforms', 'menu'], modulesManaged: true, paymentProvider: 'paynkolay' };

test('catalogue defaults: googleReviews is not sold, the rest have a TL price', () => {
  const offers = moduleAddonPrices(MODULE_ADDON_CATALOG);
  assert.deepEqual(
    offers.map((o) => [o.key, o.monthlyTry, o.monthlyUsd]),
    [
      ['pulseAi', 249, 5],
      ['aiAnalytics', 199, 4],
      ['menu', 149, 3],
      ['surveys', 149, 3],
      ['loyalty', 299, 6],
      ['externalPlatforms', 99, 2],
    ],
  );
  assert.equal(offers[0].yearlyTry, 2490);
  assert.equal(addonYearlyPrice(199), 1990);
});

test('offers: modules the plan lacks, only on managed card plans', () => {
  const keys = addonOffersForPlan(starter, MODULE_ADDON_CATALOG).map((o) => o.key);
  assert.deepEqual(keys, ['pulseAi', 'aiAnalytics', 'surveys', 'loyalty']);
  assert.deepEqual(addonOffersForPlan({ ...starter, paymentProvider: 'manual' }, MODULE_ADDON_CATALOG), []);
  assert.deepEqual(addonOffersForPlan({ ...starter, modulesManaged: false }, MODULE_ADDON_CATALOG), []);
  assert.deepEqual(addonOffersForPlan(null, MODULE_ADDON_CATALOG), []);
  const rows: ModuleAddonRow[] = MODULE_ADDON_CATALOG.map((r) =>
    r.key === 'loyalty' ? { ...r, isActive: false } : r.key === 'surveys' ? { ...r, priceTry: 0 } : r,
  );
  assert.deepEqual(
    addonOffersForPlan(starter, rows).map((o) => o.key),
    ['pulseAi', 'aiAnalytics'],
  );
});

test('parse / clamp / sum / same', () => {
  assert.deepEqual(parseAddonModulesParam('loyalty, pulseAi,bogus,pulseAi'), ['pulseAi', 'loyalty']);
  assert.deepEqual(parseAddonModulesParam(['loyalty,menu', 7]), ['menu', 'loyalty']);
  assert.deepEqual(parseAddonModulesParam(null), []);
  const offers = addonOffersForPlan(starter, MODULE_ADDON_CATALOG);
  // menu is in the plan: never charged as an add-on.
  assert.deepEqual(clampAddonModules(offers, 'menu,loyalty,googleReviews'), ['loyalty']);
  assert.equal(addonModulesMonthlyTry(offers, ['pulseAi', 'loyalty']), 548);
  assert.equal(addonModulesMonthlyTry(offers, ['menu']), 0);
  assert.ok(sameAddonModules(['loyalty', 'pulseAi'], ['pulseAi', 'loyalty']));
  assert.ok(sameAddonModules(null, []));
  assert.ok(!sameAddonModules(['loyalty'], []));
});

test('checkout href', () => {
  assert.equal(
    paynkolayCheckoutHref({ planId: 'p1', cycle: 'monthly', locale: 'tr' }),
    '/api/billing/paynkolay/checkout?planId=p1&cycle=monthly&locale=tr',
  );
  assert.equal(
    paynkolayCheckoutHref({ planId: 'p1', cycle: 'yearly', locale: 'en', extra: 2, modules: ['pulseAi', 'loyalty'] }),
    '/api/billing/paynkolay/checkout?planId=p1&cycle=yearly&locale=en&extra=2&modules=pulseAi,loyalty',
  );
  assert.equal(
    paynkolayCheckoutHref({ planId: 'p1', cycle: 'monthly', locale: 'tr', extra: 0, modules: [], review: true }),
    '/billing/tr/checkout?planId=p1&cycle=monthly',
  );
  assert.equal(
    paynkolayCheckoutHref({ planId: 'p1', cycle: 'monthly', locale: 'en', modules: ['loyalty'], review: true }),
    '/billing/en/checkout?planId=p1&cycle=monthly&modules=loyalty',
  );
});

function adminPlan(over: Partial<AdminPlanRow> = {}): AdminPlanRow {
  return {
    id: 'starter',
    nameTr: 'Başlangıç',
    nameEn: 'Starter',
    descriptionTr: '',
    descriptionEn: '',
    priceTry: 499,
    priceUsd: 10,
    priceYearlyTry: 4990,
    priceYearlyUsd: 100,
    period: 'month',
    featuresTr: [],
    featuresEn: [],
    buttonTextTr: '',
    buttonTextEn: '',
    buttonHref: '',
    isActive: true,
    isFeatured: false,
    sortOrder: 10,
    discountActive: false,
    discountType: null,
    discountValue: null,
    discountLabelTr: null,
    discountLabelEn: null,
    paymentProvider: 'paynkolay',
    moduleKeys: ['externalPlatforms', 'menu'],
    modulesManaged: true,
    maxBusinesses: 1,
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 2,
    ...over,
  } as AdminPlanRow;
}

test('amounts: package + extras + add-ons; yearly add-on = 10 months', () => {
  const plan = adminPlan();
  assert.deepEqual(paynkolayCheckoutAmounts(plan), { monthlyTry: 499, yearlyTry: 4990 });
  assert.deepEqual(paynkolayCheckoutAmounts(plan, 1), { monthlyTry: 999, yearlyTry: 9990 });
  assert.deepEqual(paynkolayCheckoutAmounts(plan, 1, 548), { monthlyTry: 1547, yearlyTry: 15470 });
  // Garbage add-on sums are ignored, never subtracted.
  assert.deepEqual(paynkolayCheckoutAmounts(plan, 0, -5), { monthlyTry: 499, yearlyTry: 4990 });
});

test('owner modules = plan ∪ add-ons ∪ membership modules, catalogue order', () => {
  assert.deepEqual(ownerModuleKeys(['externalPlatforms', 'menu'], ['loyalty', 'pulseAi']), [
    'pulseAi',
    'menu',
    'loyalty',
    'externalPlatforms',
    'attendance',
  ]);
  assert.deepEqual(ownerModuleKeys(['menu'], null), ['menu', 'attendance']);
  // Genel with one extra business and no module: still a paid membership.
  assert.deepEqual(ownerModuleKeys([], []), ['attendance']);
});

test('addons payload: owner with an active card plan gets offers and remove links', () => {
  const sub = {
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: 'starter',
    billingCycle: 'monthly',
    extraBusinesses: 1,
    addonModules: ['loyalty'],
  };
  const plan = { id: 'starter', ...starter };
  const out = buildAddonsPayload({ sub, plan, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: false, locale: 'tr' });
  assert.deepEqual(out.active, ['loyalty']);
  assert.deepEqual(
    out.offers.map((o) => o.key),
    ['pulseAi', 'aiAnalytics', 'surveys'],
  );
  assert.equal(
    out.offers[0].href,
    '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&extra=1&modules=pulseAi,loyalty',
  );
  assert.equal(out.removeHrefs.loyalty, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&extra=1');

  const review = buildAddonsPayload({ sub, plan, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: true, locale: 'en' });
  assert.ok(review.offers[0].href.startsWith('/billing/en/checkout?planId=starter&cycle=monthly&extra=1&modules='));

  // Team member: sees what is on, cannot buy.
  const team = buildAddonsPayload({ sub, plan, rows: [], viewerIsOwner: false, review: false, locale: 'tr' });
  assert.deepEqual(team, { active: ['loyalty'], offers: [], removeHrefs: {}, prices: [] });
  // Manual (admin-billed) subscriptions get no offers.
  assert.deepEqual(
    buildAddonsPayload({ sub: { ...sub, source: 'manual' }, plan, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: false, locale: 'tr' }).offers,
    [],
  );
  // past_due (grace): the add-ons still paid for stay listed and priced, nothing new is sold.
  const grace = buildAddonsPayload({ sub: { ...sub, status: 'past_due' }, plan, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: false, locale: 'tr' });
  assert.deepEqual(grace.active, ['loyalty']);
  assert.deepEqual(grace.offers, []);
  assert.deepEqual(grace.removeHrefs, {});
  assert.deepEqual(grace.prices.find((p) => p.key === 'loyalty'), { key: 'loyalty', monthlyTry: 299, yearlyTry: 2990 });
  // Canceled / expired: nothing.
  assert.deepEqual(
    buildAddonsPayload({ sub: { ...sub, status: 'expired' }, plan, rows: [], viewerIsOwner: true, review: false, locale: 'tr' }),
    { active: [], offers: [], removeHrefs: {}, prices: [] },
  );
  // Trial / free: no subscription.
  assert.deepEqual(
    buildAddonsPayload({ sub: null, plan: null, rows: [], viewerIsOwner: true, review: false, locale: 'tr' }),
    { active: [], offers: [], removeHrefs: {}, prices: [] },
  );
});

test('addons payload prices the active add-ons too (plan picker total = plan + extras + add-ons)', () => {
  const sub = {
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: 'starter',
    billingCycle: 'monthly',
    extraBusinesses: 1,
    addonModules: ['loyalty'],
  };
  const out = buildAddonsPayload({ sub, plan: { id: 'starter', ...starter }, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: false, locale: 'tr' });
  // Every module on sale, active ones included; googleReviews is not sold.
  assert.deepEqual(
    out.prices.map((p) => p.key),
    ['pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'externalPlatforms'],
  );
  // The picker button for the current plan: 499 + 1 extra × 499 (per business) + loyalty 299.
  const addons = readSummaryAddons(JSON.parse(JSON.stringify(out)));
  const kept = carriedAddons(starter, addons.active);
  assert.deepEqual(kept, ['loyalty']);
  const keptTry = carriedAddonsTry(kept, addons.prices, 'monthly');
  assert.equal(keptTry, 299);
  const starterRow = PLAN_CATALOG.find((p) => p.key === 'starter')!;
  const base = checkoutTryWithExtras(
    {
      paymentProvider: 'paynkolay',
      checkout: { monthlyTry: starterRow.priceTry, yearlyTry: starterRow.priceYearlyTry },
      extraBusiness: { tryMonthly: starterRow.extraBusinessPriceTry, usdMonthly: null, max: starterRow.maxExtraBusinesses ?? 0 },
    },
    'monthly',
    1,
  );
  assert.equal(base, 998);
  assert.equal((base as number) + (keptTry as number), 1297);
  assert.equal(carriedAddonsTry(kept, addons.prices, 'yearly'), 2990);
});
