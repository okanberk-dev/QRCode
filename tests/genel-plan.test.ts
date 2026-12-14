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
