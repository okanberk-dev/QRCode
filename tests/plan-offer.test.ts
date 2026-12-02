import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cheapestPlanFor,
  effectiveMonthlyPrice,
  formatPlanPrice,
  inEveryPlan,
  joinPlanNames,
  plansFor,
  type OfferPlan,
} from '../src/lib/plan-offer';
import { PLAN_CATALOG } from '../src/lib/plan-catalog';
import { PLAN_MODULES } from '../src/lib/plan-modules-catalog';

function plan(over: Partial<OfferPlan> & { id: string }): OfferPlan {
  return {
    name: over.id,
    moduleKeys: [],
    maxBusinesses: null,
    sortOrder: 0,
    priceMonthly: 0,
    tryPrices: null,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 },
    ...over,
  };
}

const PLANS = PLAN_CATALOG.map((c) =>
  plan({
    id: c.key,
    name: c.nameTr,
    moduleKeys: c.moduleKeys,
    maxBusinesses: c.maxBusinesses,
    sortOrder: c.sortOrder,
    priceMonthly: c.priceUsd,
    tryPrices: { monthly: c.priceTry, listMonthly: c.priceTry, yearlyTotal: c.priceYearlyTry, yearlyMonthly: Math.round(c.priceYearlyTry / 12) },
  }),
);

test('cheapestPlanFor picks the lowest tier that has the module', () => {
  assert.equal(cheapestPlanFor(PLANS, { module: 'menu' })?.id, 'starter');
  assert.equal(cheapestPlanFor(PLANS, { module: 'loyalty' })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS, { module: 'pulseAi' })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS, { module: 'googleReviews' })?.id, 'scale');
  assert.equal(cheapestPlanFor(PLANS, { module: 'nope' }), null);
});

test('business count narrows the choice', () => {
  assert.equal(cheapestPlanFor(PLANS, { minBusinesses: 2 })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS, { minBusinesses: 4 })?.id, 'scale');
  assert.equal(cheapestPlanFor(PLANS, { minBusinesses: 11 }), null);
  assert.equal(cheapestPlanFor([plan({ id: 'x', maxBusinesses: null })], { minBusinesses: 50 })?.id, 'x');
});

// The catalogue with its extra businesses (₺500 each, CLAUDE.md §15.2).
const PLANS_WITH_EXTRAS: OfferPlan[] = PLAN_CATALOG.map((c, i) => ({
  ...PLANS[i],
  extraBusiness: { max: c.maxExtraBusinesses ?? 0, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd },
}));

test('cheapestPlanFor counts the extra businesses a smaller plan needs', () => {
  // 3 businesses: Başlangıç + 2 extras is ₺1.499, Büyüme ₺999.
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { module: 'menu', minBusinesses: 3 })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { minBusinesses: 3 })?.id, 'growth');
  // 2 businesses: Başlangıç + 1 extra ties Büyüme at ₺999; the larger plan wins.
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { module: 'externalPlatforms', minBusinesses: 2 })?.id, 'growth');
  // 1 business: Başlangıç.
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { module: 'menu', minBusinesses: 1 })?.id, 'starter');
  // 10 businesses: Zincir ₺2.499 beats Büyüme + 7 extras (over the +6 cap anyway).
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { minBusinesses: 10 })?.id, 'scale');
  // 6 businesses: Büyüme + 3 extras ₺2.499 ties Zincir; Zincir is the larger plan.
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { minBusinesses: 6 })?.id, 'scale');
  // Naming order stays the tier order.
  assert.deepEqual(plansFor(PLANS_WITH_EXTRAS, { minBusinesses: 2 }).map((p) => p.id), ['starter', 'growth', 'scale']);
});

test('plansFor and inEveryPlan', () => {
  assert.deepEqual(plansFor(PLANS, { module: 'surveys' }).map((p) => p.id), ['growth', 'scale']);
  assert.equal(inEveryPlan(PLANS, { module: 'externalPlatforms' }), true);
  assert.equal(inEveryPlan(PLANS, { module: 'menu' }), true);
  assert.equal(inEveryPlan(PLANS, { module: 'loyalty' }), false);
  assert.equal(inEveryPlan([], {}), false);
});

test('price helpers', () => {
  const starter = PLANS[0];
  assert.equal(effectiveMonthlyPrice(starter), 499);
  assert.match(formatPlanPrice(starter, 'tr'), /499/);
  const usd = plan({ id: 'u', priceMonthly: 20, discount: { active: true, type: 'percent', value: 50, label: '', discountedMonthly: 10 } });
  assert.equal(effectiveMonthlyPrice(usd), 10);
  assert.equal(formatPlanPrice(usd, 'en'), '$10');
  assert.equal(joinPlanNames(['Büyüme', 'Zincir'], 'tr'), 'Büyüme ve Zincir');
  assert.equal(joinPlanNames(['A', 'B', 'C'], 'en'), 'A, B and C');
});

test('catalog: tiers only use known modules and each tier contains the one below', () => {
  const known = new Set(PLAN_MODULES.map((m) => m.key));
  let prev: Set<string> | null = null;
  for (const c of [...PLAN_CATALOG].sort((a, b) => a.sortOrder - b.sortOrder)) {
    for (const k of c.moduleKeys) assert.ok(known.has(k), `${c.key}: unknown module ${k}`);
    const cur = new Set<string>(c.moduleKeys);
    if (prev) for (const k of prev) assert.ok(cur.has(k), `${c.key} misses ${k} from the tier below`);
    prev = cur;
    assert.equal(c.featuresTr.length, c.featuresEn.length, `${c.key}: TR/EN bullet count`);
    assert.equal(c.priceYearlyTry, c.priceTry * 10, `${c.key}: yearly = 10 months`);
  }
});
