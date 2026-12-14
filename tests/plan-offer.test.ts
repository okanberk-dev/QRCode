import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cheapestPlanFor,
  effectiveMonthlyPrice,
  formatPlanPrice,
  inEveryPlan,
  isPerBusinessPlan,
  joinPlanNames,
  planBusinessCapacity,
  plansFor,
  type OfferPlan,
} from '../src/lib/plan-offer';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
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
    contactSales: c.contactSales,
  }),
);

test('cheapestPlanFor picks the lowest tier that has the module; never the contact-sales Franchise', () => {
  assert.equal(cheapestPlanFor(PLANS, { module: 'menu' })?.id, 'starter');
  assert.equal(cheapestPlanFor(PLANS, { module: 'loyalty' })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS, { module: 'pulseAi' })?.id, 'growth');
  assert.equal(cheapestPlanFor(PLANS, { module: 'googleReviews' }), null, 'only in Franchise: a meeting');
  assert.equal(cheapestPlanFor(PLANS, { module: 'nope' }), null);
});

test('business count: without extras only the one-business plans are left', () => {
  assert.equal(cheapestPlanFor(PLANS, { minBusinesses: 1 })?.id, 'starter');
  assert.equal(cheapestPlanFor(PLANS, { minBusinesses: 2 }), null);
  assert.equal(cheapestPlanFor([plan({ id: 'x', maxBusinesses: null })], { minBusinesses: 50 })?.id, 'x');
});

// The catalogue with per-business pricing (CLAUDE.md §15.2).
const PLANS_WITH_EXTRAS: OfferPlan[] = PLAN_CATALOG.map((c, i) => ({
  ...PLANS[i],
  extraBusiness: c.maxExtraBusinesses
    ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
    : null,
}));

test('per business: the cheaper plan wins at every count up to 10, the module decides', () => {
  for (const n of [1, 3, 6, 10]) {
    assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { minBusinesses: n })?.id, 'starter', `${n} businesses`);
    assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { module: 'loyalty', minBusinesses: n })?.id, 'growth');
  }
  assert.equal(cheapestPlanFor(PLANS_WITH_EXTRAS, { minBusinesses: 11 }), null);
  // Naming order stays the tier order and includes the Franchise.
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

test('isPerBusinessPlan and planBusinessCapacity', () => {
  const [starter, growth, franchise] = PLANS_WITH_EXTRAS;
  assert.equal(isPerBusinessPlan(starter), true);
  assert.equal(isPerBusinessPlan(growth), true);
  assert.equal(isPerBusinessPlan(franchise), false);
  assert.equal(planBusinessCapacity(starter), 10);
  assert.equal(planBusinessCapacity(franchise), null);
  // An extra business priced differently from the plan is not per business.
  assert.equal(
    isPerBusinessPlan({ ...starter, extraBusiness: { max: 2, tryMonthly: 500, usdMonthly: 10 } }),
    false,
  );
});
