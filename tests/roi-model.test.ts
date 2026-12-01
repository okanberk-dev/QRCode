import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROI_DEFAULTS,
  ROI_HOURLY_LIMITS,
  computeRoi,
  formatRoiMoney,
  normalizeRoiInputs,
  roiCurrency,
} from '../src/lib/roi/roi-model';
import { roiPlanOptions } from '../src/lib/roi/roi-plans';
import type { OfferPlan } from '../src/lib/plan-offer';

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

const tl = (monthly: number) => ({ monthly, listMonthly: monthly, yearlyTotal: monthly * 10, yearlyMonthly: Math.round((monthly * 10) / 12) });

test('currency follows the page locale: TL on tr, USD on en', () => {
  assert.equal(roiCurrency('tr'), 'TRY');
  assert.equal(roiCurrency('en'), 'USD');
});

test('defaults: 250 TL an hour on tr, $20 on en', () => {
  assert.equal(ROI_DEFAULTS.tr.hourlyCost, 250);
  assert.equal(ROI_DEFAULTS.en.hourlyCost, 20);
  assert.equal(normalizeRoiInputs({}, 'tr').hourlyCost, 250);
  assert.equal(normalizeRoiInputs({}, 'en').hourlyCost, 20);
  assert.equal(normalizeRoiInputs({}, 'tr').planMonthly, null);
});

test('hourly cost is clamped to the range of the page currency', () => {
  assert.equal(normalizeRoiInputs({ hourlyCost: 10 }, 'tr').hourlyCost, ROI_HOURLY_LIMITS.TRY.min);
  assert.equal(normalizeRoiInputs({ hourlyCost: 99_999 }, 'tr').hourlyCost, ROI_HOURLY_LIMITS.TRY.max);
  assert.equal(normalizeRoiInputs({ hourlyCost: 500 }, 'tr').hourlyCost, 500);
  assert.equal(normalizeRoiInputs({ hourlyCost: 500 }, 'en').hourlyCost, ROI_HOURLY_LIMITS.USD.max);
  assert.equal(normalizeRoiInputs({ hourlyCost: 'abc' }, 'en').hourlyCost, 20);
});

test('old USD-only keys are ignored, so a stale page cannot pass dollars as lira', () => {
  const inputs = normalizeRoiInputs({ hourlyCostUsd: 8, planMonthlyUsd: 20 } as never, 'tr');
  assert.equal(inputs.hourlyCost, 250);
  assert.equal(inputs.planMonthly, null);
});

test('the estimate is computed in the page currency (TL example)', () => {
  const inputs = normalizeRoiInputs(
    {
      monthlyCustomers: 1500,
      ratingRatePct: 5,
      replySharePct: 40,
      minutesManual: 5,
      minutesWithDraft: 2,
      hourlyCost: 250,
      planMonthly: 999,
    },
    'tr',
  );
  const r = computeRoi(inputs);
  assert.equal(r.ratingsPerMonth, 75);
  assert.equal(r.repliesPerMonth, 30);
  assert.equal(r.hoursManual, 2.5);
  assert.equal(r.hoursWithDrafts, 1);
  assert.equal(r.hoursSaved, 1.5);
  assert.equal(r.timeValue, 375);
  assert.equal(r.planMonthly, 999);
  assert.equal(r.monthlyDifference, -624);
  assert.equal(r.yearlyDifference, -7488);
});

test('without a plan there is no difference', () => {
  const r = computeRoi(normalizeRoiInputs({ planMonthly: null }, 'tr'));
  assert.equal(r.planMonthly, null);
  assert.equal(r.monthlyDifference, null);
  assert.equal(r.yearlyDifference, null);
});

test('formatRoiMoney: lira with Turkish grouping, dollars with English grouping', () => {
  assert.equal(formatRoiMoney(1250, 'tr'), '₺1.250');
  assert.equal(formatRoiMoney(-624, 'tr'), '−₺624');
  assert.equal(formatRoiMoney(7488, 'tr', { signed: true }), '+₺7.488');
  assert.equal(formatRoiMoney(1250, 'en'), '$1,250');
  assert.equal(formatRoiMoney(-40, 'en', { signed: true }), '−$40');
  assert.equal(formatRoiMoney(0, 'tr', { signed: true }), '₺0');
  // Values that round to zero never show a lone minus.
  assert.equal(formatRoiMoney(-0.4, 'tr'), '₺0');
});

test('roiPlanOptions: tr uses the TL card price and drops plans without one', () => {
  const plans = [
    plan({ id: 'starter', sortOrder: 1, priceMonthly: 10, tryPrices: tl(499), moduleKeys: ['menu'] }),
    plan({ id: 'growth', sortOrder: 2, priceMonthly: 20, tryPrices: tl(999), moduleKeys: ['pulseAi'] }),
    plan({ id: 'scale', sortOrder: 3, priceMonthly: 50, tryPrices: null, moduleKeys: ['pulseAi'] }),
  ];
  assert.deepEqual(roiPlanOptions(plans, 'tr'), [{ id: 'growth', name: 'growth', priceMonthly: 999 }]);
});

test('roiPlanOptions: en uses the USD list price with an active discount', () => {
  const plans = [
    plan({ id: 'growth', sortOrder: 2, priceMonthly: 20, moduleKeys: ['pulseAi'] }),
    plan({
      id: 'scale',
      sortOrder: 3,
      priceMonthly: 50,
      moduleKeys: ['pulseAi'],
      discount: { active: true, type: 'fixed', value: 10, label: '', discountedMonthly: 40 },
    }),
    plan({ id: 'starter', sortOrder: 1, priceMonthly: 10, moduleKeys: ['menu'] }),
  ];
  assert.deepEqual(roiPlanOptions(plans, 'en'), [
    { id: 'growth', name: 'growth', priceMonthly: 20 },
    { id: 'scale', name: 'scale', priceMonthly: 40 },
  ]);
});

test('roiPlanOptions: every plan is offered when none lists Pulse AI', () => {
  const plans = [
    plan({ id: 'b', sortOrder: 2, tryPrices: tl(999) }),
    plan({ id: 'a', sortOrder: 1, tryPrices: tl(499) }),
  ];
  assert.deepEqual(
    roiPlanOptions(plans, 'tr').map((p) => p.id),
    ['a', 'b'],
  );
});
