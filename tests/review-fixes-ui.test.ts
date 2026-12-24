import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ADMIN_FREE_PLAN_REFUSED,
  adminCanonicalAmount,
  adminFreePlanSubscriptionRefusal,
  isMoveToFreePlan,
  parseAdminExtras,
} from '../src/lib/admin-billing-rules';
import { FREE_PLAN } from '../src/lib/free-tier';
import { readAccount } from '../src/hooks/useMarketingAuth';
import { stepperExtras } from '../src/components/marketing/PricingPlans';
import { parseRoiCustomCost } from '../src/lib/roi/roi-custom-cost';
import { computeRoi, normalizeRoiInputs } from '../src/lib/roi/roi-model';

const read = (rel: string) => readFileSync(path.join(__dirname, '..', rel), 'utf8');

// ── Finding 1: an admin putting an owner on the free plan ──────────────────

test('only a change onto the free plan is a move', () => {
  assert.equal(isMoveToFreePlan(FREE_PLAN, 'monthly'), true);
  assert.equal(isMoveToFreePlan(FREE_PLAN, 'trial'), true);
  assert.equal(isMoveToFreePlan(FREE_PLAN, 'expired'), true);
  assert.equal(isMoveToFreePlan(FREE_PLAN, FREE_PLAN), false);
  assert.equal(isMoveToFreePlan('monthly', FREE_PLAN), false);
  assert.equal(isMoveToFreePlan(null, 'monthly'), false);
});

test('the free plan is allowed for any business count (2026-12-14); only an active plan subscription refuses it', () => {
  assert.equal(ADMIN_FREE_PLAN_REFUSED, 'free_plan_refused');
});

test('both admin routes lock the owner and switch paid modules off in one transaction, without a business-count refusal', () => {
  for (const rel of ['src/app/api/admin/members/[id]/route.ts', 'src/app/api/admin/members/[id]/billing/route.ts']) {
    const src = read(rel);
    assert.match(src, /FOR UPDATE/, `${rel} locks the owner row`);
    assert.doesNotMatch(src, /adminFreePlanRefusal/, `${rel} does not refuse several businesses`);
    assert.match(src, /adminFreePlanSubscriptionRefusal\(/, `${rel} still refuses an active plan subscription`);
    assert.match(src, /applyModuleSwitchesInTx\(tx, (id|userId), FREE_TIER\.moduleKeys\)/, `${rel} turns modules off`);
    assert.match(src, /status: 400/, `${rel} answers 400`);
    assert.match(src, /revalidatePublicMenu/, `${rel} refreshes unpublished menus`);
  }
  // A linked tier never switches the free owner's modules back on.
  assert.match(read('src/app/api/admin/members/[id]/billing/route.ts'), /plan !== FREE_PLAN && \(subscriptionPlanId/);
});

// ── Finding 10: admin canonical amount includes extra businesses ──────────

const growth = {
  monthlyAmount: 20,
  yearlyAmountTotal: 200,
  extraBusiness: { max: 6, tryMonthly: 249, usdMonthly: 5 },
};

test('canonical amount = plan + n × extra price, a year = 10 months', () => {
  assert.equal(adminCanonicalAmount(growth, 'monthly', 0), 20);
  assert.equal(adminCanonicalAmount(growth, 'monthly', 2), 30);
  assert.equal(adminCanonicalAmount(growth, 'yearly', 0), 200);
  assert.equal(adminCanonicalAmount(growth, 'yearly', 2), 300);
  assert.equal(adminCanonicalAmount(growth, 'monthly', 6), 50);
});

test('no canonical amount when the extras cannot be priced', () => {
  assert.equal(adminCanonicalAmount(growth, 'monthly', 7), null, 'more than the plan offers');
  assert.equal(adminCanonicalAmount({ ...growth, extraBusiness: null }, 'monthly', 1), null, 'no add-on');
  assert.equal(
    adminCanonicalAmount({ ...growth, extraBusiness: { max: 6, tryMonthly: 249, usdMonthly: null } }, 'monthly', 1),
    null,
    'no USD extra price',
  );
  assert.equal(adminCanonicalAmount(growth, '', 0), null, 'no cycle');
  assert.equal(adminCanonicalAmount(null, 'monthly', 0), null, 'no tier');
});

test('admin extras input parses to a whole number ≥ 0', () => {
  assert.equal(parseAdminExtras('2'), 2);
  assert.equal(parseAdminExtras('2.7'), 2);
  assert.equal(parseAdminExtras(''), 0);
  assert.equal(parseAdminExtras('-3'), 0);
  assert.equal(parseAdminExtras('abc'), 0);
  assert.equal(parseAdminExtras(4), 4);
});

test('the admin billing catalog carries the extra-business offer', () => {
  assert.match(read('src/app/api/admin/members/[id]/billing/route.ts'), /extraBusiness: extraBusinessOffer\(admin\)/);
});

// ── Finding 9: the pricing stepper keeps the extras the owner pays for ─────

test('/api/auth/me account passes the card plan and its extras through', () => {
  const a = readAccount({ role: 'restaurant_owner', plan: 'monthly', trialEndsAt: null, businessCount: 3, currentPlanId: 'growth', extraBusinesses: 2 });
  assert.equal(a?.currentPlanId, 'growth');
  assert.equal(a?.extraBusinesses, 2);
  const bad = readAccount({ role: 'restaurant_owner', plan: 'monthly', businessCount: 1, currentPlanId: '', extraBusinesses: -1 });
  assert.equal(bad?.currentPlanId, null);
  assert.equal(bad?.extraBusinesses, 0);
  const old = readAccount({ role: 'restaurant_owner', plan: 'trial', businessCount: 1 });
  assert.equal(old?.currentPlanId, null);
  assert.equal(old?.extraBusinesses, 0);
  assert.equal(old?.contract, false);
  assert.equal(readAccount({ role: 'restaurant_owner', plan: 'yearly', businessCount: 3, contract: true })?.contract, true);
});

test('/api/auth/me reads extras only from an active card subscription', () => {
  const src = read('src/app/api/auth/me/route.ts');
  assert.match(src, /sub\.source === 'paynkolay' && sub\.status === 'active'/);
});

test("the owner's own plan starts at the paid extras; the floor stays what the businesses need", () => {
  // Büyüme (3 included, +6) paid with +2 extras, owner has 3 businesses.
  assert.deepEqual(stepperExtras({ canAddBusinesses: true, extraMax: 6, needed: 0, ownPlan: true, paidExtras: 2 }), {
    floor: 0,
    kept: 2,
    start: 2,
  });
  // Another plan: only the need counts.
  assert.deepEqual(stepperExtras({ canAddBusinesses: true, extraMax: 6, needed: 0, ownPlan: false, paidExtras: 2 }), {
    floor: 0,
    kept: 0,
    start: 0,
  });
  // The need wins when it is larger.
  assert.equal(stepperExtras({ canAddBusinesses: true, extraMax: 6, needed: 4, ownPlan: true, paidExtras: 2 }).start, 4);
  // Never above the plan's maximum (the admin may have lowered it).
  assert.equal(stepperExtras({ canAddBusinesses: true, extraMax: 3, needed: 0, ownPlan: true, paidExtras: 5 }).start, 3);
  // No add-on in the page currency: no extras at all.
  assert.deepEqual(stepperExtras({ canAddBusinesses: false, extraMax: 0, needed: 0, ownPlan: true, paidExtras: 2 }), {
    floor: 0,
    kept: 0,
    start: 0,
  });
});

// ── Finding 12: the ROI custom monthly cost is in major units ──────────────

test('custom monthly cost is read in TL / USD, not kuruş / cents', () => {
  assert.equal(parseRoiCustomCost('999'), 999);
  assert.equal(parseRoiCustomCost('20'), 20);
  assert.equal(parseRoiCustomCost('1.250'), 1250);
  assert.equal(parseRoiCustomCost('1.234,56'), 1234.56);
  assert.equal(parseRoiCustomCost('1,250.50'), 1250.5);
  assert.equal(parseRoiCustomCost(''), null);
  assert.equal(parseRoiCustomCost('   '), null);
  assert.equal(parseRoiCustomCost('abc'), null);
});

test('the typed cost reaches the estimate (and the server, PDF and mails) unchanged', () => {
  const inputs = normalizeRoiInputs({ planMonthly: parseRoiCustomCost('999') }, 'tr');
  assert.equal(inputs.planMonthly, 999);
  const result = computeRoi(inputs);
  assert.equal(result.planMonthly, 999);
  assert.equal(result.monthlyDifference, Math.round(result.timeValue - 999));
  // The calculator no longer feeds parsePriceInput's minor units straight in.
  assert.doesNotMatch(read('src/components/marketing/RoiCalculator.tsx'), /parsePriceInput\(/);
});

test('admin free plan: refused while an active plan subscription would outrank it', () => {
  assert.match(adminFreePlanSubscriptionRefusal({ status: 'active', subscriptionPlanId: 'growth' }) ?? '', /aboneliği iptal/);
  assert.equal(adminFreePlanSubscriptionRefusal({ status: 'canceled', subscriptionPlanId: 'growth' }), null);
  assert.equal(adminFreePlanSubscriptionRefusal({ status: 'active', subscriptionPlanId: null }), null, 'manual plan without a tier');
  assert.equal(adminFreePlanSubscriptionRefusal(null), null);
});

test('admin routes lock the subscription before the owner row (settlement lock order)', () => {
  for (const file of ['src/app/api/admin/members/[id]/route.ts', 'src/app/api/admin/members/[id]/billing/route.ts']) {
    const src = readFileSync(path.join(process.cwd(), file), 'utf8');
    const sub = src.indexOf('FROM "billing_subscriptions" WHERE "user_id"');
    const user = src.indexOf('SELECT "plan" FROM "users"');
    assert.ok(sub > 0 && user > sub, `${file}: subscription lock must come first`);
  }
});
