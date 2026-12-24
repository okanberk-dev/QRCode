import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODULE_ADDON_CATALOG,
  addonModulesMonthlyTry,
  addonOffersForPlan,
  addonYearlyPrice,
  clampAddonModules,
  heldAddons,
  parseAddonModulesParam,
  sameAddonModules,
  type ModuleAddonRow,
} from '../src/lib/module-addons';
import { paynkolayCheckoutHref } from '../src/lib/billing/checkout-href';
import { buildAddonsPayload } from '../src/lib/billing/addon-offers';
import { ownerModuleKeys } from '../src/lib/plan-modules';
import { paynkolayCheckoutAmounts, type AdminPlanRow } from '../src/lib/subscription-plans';

const starter = { priceTry: 499, moduleKeys: ['externalPlatforms', 'menu'], modulesManaged: true, paymentProvider: 'paynkolay' };
/** Everything sold one by one before 2026-12-24. */
const EVERY = ['pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'externalPlatforms', 'googleReviews'];

test('renewal prices of the old add-ons: every module but Google replies has one', () => {
  const offers = addonOffersForPlan({ ...starter, moduleKeys: [] }, MODULE_ADDON_CATALOG, EVERY);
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

test('offers: only modules the owner already has, that the plan lacks, on managed card plans', () => {
  const keys = (plan: Parameters<typeof addonOffersForPlan>[0], held: string[], rows: readonly ModuleAddonRow[] = MODULE_ADDON_CATALOG) =>
    addonOffersForPlan(plan, rows, held).map((o) => o.key);
  assert.deepEqual(keys(starter, []), [], 'nothing new is sold');
  assert.deepEqual(keys(starter, ['loyalty']), ['loyalty']);
  assert.deepEqual(keys(starter, EVERY), ['pulseAi', 'aiAnalytics', 'surveys', 'loyalty']);
  assert.deepEqual(keys({ ...starter, paymentProvider: 'manual' }, EVERY), []);
  assert.deepEqual(keys({ ...starter, modulesManaged: false }, EVERY), []);
  assert.deepEqual(keys(null, EVERY), []);
  const rows = MODULE_ADDON_CATALOG.map((r) =>
    r.key === 'loyalty' ? { ...r, isActive: false } : r.key === 'surveys' ? { ...r, priceTry: 0 } : r,
  );
  assert.deepEqual(keys(starter, EVERY, rows), ['pulseAi', 'aiAnalytics']);
});

test('held add-ons belong to the plan they were bought on', () => {
  const sub = { status: 'active', subscriptionPlanId: 'genel', addonModules: ['loyalty'] };
  assert.deepEqual(heldAddons(sub, 'genel'), ['loyalty']);
  assert.deepEqual(heldAddons({ ...sub, status: 'past_due' }, 'genel'), ['loyalty']);
  assert.deepEqual(heldAddons({ ...sub, status: 'expired' }, 'genel'), []);
  assert.deepEqual(heldAddons(sub, 'standard'), []);
  assert.deepEqual(heldAddons(null, 'genel'), []);
});

test('parse / clamp / sum / same', () => {
  assert.deepEqual(parseAddonModulesParam('loyalty, pulseAi,bogus,pulseAi'), ['pulseAi', 'loyalty']);
  assert.deepEqual(parseAddonModulesParam(['loyalty,menu', 7]), ['menu', 'loyalty']);
  assert.deepEqual(parseAddonModulesParam(null), []);
  const offers = addonOffersForPlan(starter, MODULE_ADDON_CATALOG, EVERY);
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

test('addons payload: what the owner still pays for, and a checkout without each of them', () => {
  const sub = {
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: 'genel',
    billingCycle: 'monthly',
    extraBusinesses: 1,
    addonModules: ['loyalty', 'pulseAi'],
  };
  const plan = { id: 'genel', priceTry: 0, moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay' };
  const base = { sub, plan, rows: MODULE_ADDON_CATALOG, viewerIsOwner: true, review: false, locale: 'tr' as const };
  assert.deepEqual(buildAddonsPayload(base), {
    active: ['pulseAi', 'loyalty'],
    removeHrefs: {
      pulseAi: '/api/billing/paynkolay/checkout?planId=genel&cycle=monthly&locale=tr&extra=1&modules=loyalty',
      loyalty: '/api/billing/paynkolay/checkout?planId=genel&cycle=monthly&locale=tr&extra=1&modules=pulseAi',
    },
  });
  assert.equal(
    buildAddonsPayload({ ...base, review: true, locale: 'en' }).removeHrefs.loyalty,
    '/billing/en/checkout?planId=genel&cycle=monthly&extra=1&modules=pulseAi',
  );
  // The last module with no extra business: nothing would be left to pay on Genel.
  const last = { ...sub, extraBusinesses: 0, addonModules: ['loyalty'] };
  assert.deepEqual(buildAddonsPayload({ ...base, sub: last }), { active: ['loyalty'], removeHrefs: {} });
  // A plan with its own price can always be extended without it.
  assert.ok(buildAddonsPayload({ ...base, sub: { ...last, subscriptionPlanId: 'starter' }, plan: { id: 'starter', ...starter } }).removeHrefs.loyalty);

  // Team member, admin-billed and grace period: listed, no link. Ended or no subscription: nothing.
  assert.deepEqual(buildAddonsPayload({ ...base, viewerIsOwner: false }), { active: ['pulseAi', 'loyalty'], removeHrefs: {} });
  assert.deepEqual(buildAddonsPayload({ ...base, sub: { ...sub, status: 'past_due' } }), { active: ['pulseAi', 'loyalty'], removeHrefs: {} });
  assert.deepEqual(buildAddonsPayload({ ...base, sub: { ...sub, source: 'manual' } }).removeHrefs, {});
  for (const other of [{ ...sub, status: 'expired' }, null]) {
    assert.deepEqual(buildAddonsPayload({ ...base, sub: other }), { active: [], removeHrefs: {} });
  }
});
