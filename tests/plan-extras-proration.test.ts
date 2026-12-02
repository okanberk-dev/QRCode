import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planChangeCreditDays, planChangeCreditStart, PLAN_CHANGE_CREDIT_MAX_DAYS } from '../src/lib/billing/paynkolay-billing';
import {
  clampExtraBusinesses,
  extraBusinessOffer,
  extraBusinessesAmount,
  paynkolayCheckoutAmounts,
  toAdminRow,
} from '../src/lib/subscription-plans';
import { PLAN_CATALOG, catalogPlanData } from '../src/lib/plan-catalog';
import { cheapestPlanFor, extrasNeeded, formatPlanPrice, monthlyPriceFor, type OfferPlan } from '../src/lib/plan-offer';
import { afterLapseSentence, FREE_TIER, freeTierEligible } from '../src/lib/free-tier';

const DAY = 24 * 60 * 60_000;
const now = new Date('2026-12-10T09:00:00Z');

function row(key: 'starter' | 'growth' | 'scale') {
  const c = PLAN_CATALOG.find((p) => p.key === key)!;
  return toAdminRow({
    id: key,
    ...catalogPlanData(c),
    discountType: null,
    discountValue: null,
    discountLabelTr: null,
    discountLabelEn: null,
    createdAt: now,
    updatedAt: now,
  });
}

test('extra businesses: catalog offers and clamping', () => {
  // One price in every package: 500 TL / 10 USD a month (CLAUDE.md §15.2).
  assert.deepEqual(extraBusinessOffer(row('starter')), { max: 2, tryMonthly: 500, usdMonthly: 10 });
  assert.deepEqual(extraBusinessOffer(row('scale')), { max: 20, tryMonthly: 500, usdMonthly: 10 });
  assert.equal(clampExtraBusinesses(row('growth'), '3'), 3);
  assert.equal(clampExtraBusinesses(row('growth'), '60'), 6);
  assert.equal(clampExtraBusinesses(row('growth'), '-1'), 0);
  assert.equal(clampExtraBusinesses(row('growth'), 'abc'), 0);
  assert.equal(clampExtraBusinesses(row('growth'), '1.5'), 0);
  assert.equal(extraBusinessOffer({ ...row('growth'), maxBusinesses: null }), null, 'no add-on without a cap');
});

test('extra businesses: checkout amounts include them (yearly = 10 months)', () => {
  assert.deepEqual(paynkolayCheckoutAmounts(row('growth'), 0), { monthlyTry: 999, yearlyTry: 9990 });
  assert.deepEqual(paynkolayCheckoutAmounts(row('growth'), 2), { monthlyTry: 999 + 1000, yearlyTry: 9990 + 10000 });
  assert.equal(paynkolayCheckoutAmounts(row('starter'), 3), null, 'more than the maximum is refused');
  assert.equal(paynkolayCheckoutAmounts({ ...row('growth'), extraBusinessPriceTry: null }, 1), null, 'no TL price: refused');
  assert.equal(extraBusinessesAmount(extraBusinessOffer(row('scale')), 5, 'monthly', 'USD'), 50);
});

test('extra businesses: the add-on never beats the next plan at its own size', () => {
  const amount = (key: 'starter' | 'growth' | 'scale', extras: number) => paynkolayCheckoutAmounts(row(key), extras)!.monthlyTry!;
  // 3 businesses: Başlangıç + 2 (1.499 TL) costs more than Büyüme (999 TL, more modules).
  assert.ok(amount('starter', 2) >= amount('growth', 0));
  // 9 businesses: Büyüme + 6 (3.999 TL) costs more than Zincir (2.499 TL, 10 businesses).
  assert.ok(amount('growth', 6) >= amount('scale', 0));
});

test('plan offer: extras let a smaller plan cover more businesses', () => {
  const plans: OfferPlan[] = (['starter', 'growth', 'scale'] as const).map((key) => {
    const c = PLAN_CATALOG.find((p) => p.key === key)!;
    return {
      id: key,
      name: c.nameTr,
      moduleKeys: c.moduleKeys,
      maxBusinesses: c.maxBusinesses,
      sortOrder: c.sortOrder,
      priceMonthly: c.priceUsd,
      tryPrices: { monthly: c.priceTry, listMonthly: c.priceTry, yearlyTotal: c.priceYearlyTry, yearlyMonthly: c.priceTry },
      discount: { active: false, type: null, value: null, label: '', discountedMonthly: c.priceUsd },
      extraBusiness: extraBusinessOffer(row(key)),
    };
  });
  assert.equal(extrasNeeded(plans[1], 4), 1);
  assert.equal(extrasNeeded(plans[1], 10), null);
  assert.equal(cheapestPlanFor(plans, { minBusinesses: 4 })?.id, 'growth');
  assert.equal(cheapestPlanFor(plans, { minBusinesses: 10 })?.id, 'scale');
  assert.equal(cheapestPlanFor(plans, { minBusinesses: 31 }), null);
  assert.equal(monthlyPriceFor(plans[1], 4), 999 + 500);
  assert.match(formatPlanPrice(plans[1], 'tr', 4), /1\.499/);
});

test('plan change: unused days carry over by value', () => {
  const current = {
    source: 'paynkolay',
    status: 'active',
    renewsAt: new Date(now.getTime() + 15 * DAY),
    amount: 999,
    currency: 'TRY',
    billingCycle: 'monthly',
  };
  // 15 of ~30.4 days of 999 TL ≈ 492.7 TL → days of a 2.499 TL month (≈ 82.2 TL/day) = 5.
  assert.equal(planChangeCreditDays({ current, newAmount: 2499, newCycle: 'monthly', now }), 5);
  // Downgrade to 499 TL: ≈ 30 days.
  assert.equal(planChangeCreditDays({ current, newAmount: 499, newCycle: 'monthly', now }), 30);
  const start = planChangeCreditStart({ current, newAmount: 499, newCycle: 'monthly', now });
  assert.equal(start?.getTime(), now.getTime() + 30 * DAY);
});

test('plan change: no carry-over without a running card period', () => {
  const base = { source: 'paynkolay', status: 'active', renewsAt: new Date(now.getTime() + 10 * DAY), amount: 999, currency: 'TRY', billingCycle: 'monthly' };
  const credit = (over: Partial<typeof base>) => planChangeCreditDays({ current: { ...base, ...over }, newAmount: 999, newCycle: 'monthly', now });
  assert.equal(credit({ source: 'manual' }), 0);
  assert.equal(credit({ status: 'canceled' }), 0);
  assert.equal(credit({ currency: 'USD' }), 0);
  assert.equal(credit({ renewsAt: new Date(now.getTime() - DAY) }), 0);
  assert.equal(credit({ amount: 0 }), 0);
  assert.equal(planChangeCreditDays({ current: null, newAmount: 999, newCycle: 'monthly', now }), 0);
  assert.equal(planChangeCreditStart({ current: null, newAmount: 999, newCycle: 'monthly', now }), null);
});

test('plan change: long yearly downgrade is capped', () => {
  const current = { source: 'paynkolay', status: 'active', renewsAt: new Date(now.getTime() + 300 * DAY), amount: 24990, currency: 'TRY', billingCycle: 'yearly' };
  assert.equal(planChangeCreditDays({ current, newAmount: 499, newCycle: 'monthly', now }), PLAN_CHANGE_CREDIT_MAX_DAYS);
});

test('free plan: one business, no modules, honest lapse sentence', () => {
  assert.equal(FREE_TIER.maxBusinesses, 1);
  assert.deepEqual(FREE_TIER.moduleKeys, []);
  assert.equal(freeTierEligible(0), true);
  assert.equal(freeTierEligible(1), true);
  assert.equal(freeTierEligible(2), false);
  assert.match(afterLapseSentence(1, 'tr'), /ücretsiz pakette devam eder/);
  assert.match(afterLapseSentence(3, 'tr'), /panel, bir paket seçene kadar kapanır/);
  assert.match(afterLapseSentence(3, 'en'), /panel closes/);
  assert.equal(FREE_TIER.featuresTr.length, FREE_TIER.featuresEn.length);
});

test('plan change: trial days before a period paid during the trial are not carried over', () => {
  // Paid during the trial: the 30-day period starts when the trial ends in 10 days.
  const trialEndsAt = new Date(now.getTime() + 10 * DAY);
  const current = { source: 'paynkolay', status: 'active', renewsAt: new Date(trialEndsAt.getTime() + 30 * DAY), amount: 999, currency: 'TRY', billingCycle: 'monthly' };
  const withTrial = planChangeCreditDays({ current, newAmount: 999, newCycle: 'monthly', now, trialEndsAt });
  const without = planChangeCreditDays({ current, newAmount: 999, newCycle: 'monthly', now });
  assert.equal(withTrial, 30, 'only the paid 30 days carry over');
  assert.equal(without, 40);
  // A trial that already ended changes nothing.
  assert.equal(planChangeCreditDays({ current, newAmount: 999, newCycle: 'monthly', now, trialEndsAt: new Date(now.getTime() - DAY) }), 40);
});
