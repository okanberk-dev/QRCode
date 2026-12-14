/**
 * Genel plan (CLAUDE.md §15.2, 2026-12-14): free base plan, modules sold one
 * by one, retired plans payable only for their own subscribers.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAN_CATALOG,
  catalogPlanData,
  isFreeBasePlanRow,
  RETIRED_PLAN_MATCH_NAMES,
} from '../src/lib/plan-catalog';
import { paynkolayCheckoutAmounts, toPublicPlan, type AdminPlanRow } from '../src/lib/subscription-plans';
import { planCheckoutAllowed } from '../src/lib/billing/plan-availability';
import { freeBasePlan } from '../src/lib/plan-offer';
import { businessLimitMessage, extraBusinessCheckoutHref, isBusinessLimitReached, ownerBusinessLimitFrom } from '../src/lib/plan-limits';

function row(key: 'genel' | 'scale', id = key): AdminPlanRow {
  const { key: _k, matchNames: _m, ...data } = PLAN_CATALOG.find((p) => p.key === key)!;
  const now = new Date('2026-12-14T00:00:00Z');
  return {
    id,
    ...catalogPlanData(data),
    discountType: null,
    discountValue: null,
    discountLabelTr: null,
    discountLabelEn: null,
    createdAt: now,
    updatedAt: now,
  } as AdminPlanRow;
}

describe('Genel plan', () => {
  it('the catalog sells Genel (free base) and Franchise only', () => {
    assert.deepEqual(
      PLAN_CATALOG.map((p) => p.key),
      ['genel', 'scale'],
    );
    assert.ok(isFreeBasePlanRow(row('genel')));
    assert.equal(isFreeBasePlanRow(row('scale')), false, 'Franchise is contact-sales');
    assert.deepEqual([...RETIRED_PLAN_MATCH_NAMES], ['starter', 'growth']);
  });

  it('Genel includes one business and no module', () => {
    const genel = row('genel');
    assert.equal(genel.maxBusinesses, 1);
    assert.deepEqual(genel.moduleKeys, []);
    assert.equal(genel.extraBusinessPriceTry, 499);
  });

  it('checkout charges only the picked modules and extra businesses', () => {
    const genel = row('genel');
    assert.equal(paynkolayCheckoutAmounts(genel, 0, 0)?.monthlyTry, null, 'nothing picked, nothing to pay');
    assert.deepEqual(paynkolayCheckoutAmounts(genel, 0, 249), { monthlyTry: 249, yearlyTry: 2490 });
    assert.deepEqual(paynkolayCheckoutAmounts(genel, 2, 0), { monthlyTry: 998, yearlyTry: 9980 });
    assert.deepEqual(paynkolayCheckoutAmounts(genel, 1, 299), { monthlyTry: 798, yearlyTry: 7980 });
    assert.equal(paynkolayCheckoutAmounts(genel, 10, 0), null, 'above the extra-business cap');
    assert.equal(paynkolayCheckoutAmounts(row('scale'), 0, 249), null, 'Franchise is never card-paid');
  });

  it('the public projection marks Genel as the free base plan', () => {
    const plan = toPublicPlan(row('genel'), 'tr', { checkoutEnabled: true });
    assert.equal(plan.freeBase, true);
    assert.equal(plan.modulesManaged, true);
    assert.equal(freeBasePlan([toPublicPlan(row('scale'), 'tr', { checkoutEnabled: true }), plan])?.id, 'genel');
  });

  it('a retired plan stays payable only for its own active subscriber', () => {
    const retired = { id: 'growth', isActive: false };
    assert.equal(planCheckoutAllowed({ id: 'genel', isActive: true }, null), true);
    assert.equal(planCheckoutAllowed(retired, null), false);
    assert.equal(planCheckoutAllowed(retired, { subscriptionPlanId: 'growth', status: 'active' }), true);
    assert.equal(planCheckoutAllowed(retired, { subscriptionPlanId: 'growth', status: 'past_due' }), true);
    assert.equal(planCheckoutAllowed(retired, { subscriptionPlanId: 'growth', status: 'expired' }), false);
    assert.equal(planCheckoutAllowed(retired, { subscriptionPlanId: 'starter', status: 'active' }), false);
  });
});

describe('multi-business owners stay on Genel (2026-12-14)', () => {
  const base = { id: 'genel', maxBusinesses: 1, maxExtraBusinesses: 9, extraBusinessPriceTry: 499, extraBusinessPriceUsd: 10 };

  it('one business: one included, the next one is one paid extra', () => {
    const limit = ownerBusinessLimitFrom({ sub: null, userPlan: 'free', businessCount: 1, freeBasePlan: base });
    assert.equal(limit?.maxBusinesses, 1);
    assert.equal(limit?.extra?.next, 1);
    assert.match(businessLimitMessage(limit!, 'tr'), /aylık 499 TL ile kartla ekleyebilirsiniz/);
  });

  it('three businesses: all kept free; a fourth means paying for the three beyond the included one', () => {
    const limit = ownerBusinessLimitFrom({ sub: null, userPlan: 'free', businessCount: 3, freeBasePlan: base });
    assert.ok(limit);
    assert.equal(limit.isFree, true);
    assert.equal(limit.maxBusinesses, 3, 'existing businesses stay covered');
    assert.equal(isBusinessLimitReached(3, limit.maxBusinesses), true, 'a new one is not free');
    assert.equal(isBusinessLimitReached(2, limit.maxBusinesses), false, 'all three can stay');
    assert.equal(limit.extra?.next, 3);
    assert.match(extraBusinessCheckoutHref(limit, 'tr') ?? '', /planId=genel&cycle=monthly&locale=tr&extra=3$/);
    assert.match(businessLimitMessage(limit, 'tr'), /İşletmeleriniz Genel pakette ücretsiz kalır/);
    assert.match(businessLimitMessage(limit, 'tr'), /3 ek işletmeyi kartla ödersiniz: aylık 1\.497 TL/);
    assert.match(businessLimitMessage(limit, 'en'), /3 extra businesses: 1,497 TL a month/);
  });

  it('beyond the card limit: no card offer, the message points at Franchise', () => {
    const limit = ownerBusinessLimitFrom({ sub: null, userPlan: 'free', businessCount: 10, freeBasePlan: base });
    assert.equal(limit?.maxBusinesses, 10);
    assert.equal(limit?.extra, null);
    assert.match(businessLimitMessage(limit!, 'tr'), /Franchise görüşmesi/);
  });
});
