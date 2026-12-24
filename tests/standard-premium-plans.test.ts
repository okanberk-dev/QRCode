/**
 * Standart and Premium (CLAUDE.md §15.2, 2026-12-24): the plans on sale, free
 * use when nobody pays, and older subscribers who keep their plan and price.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAN_CATALOG, RETIRED_PLAN_MATCH_NAMES, isFreeBasePlanRow } from '../src/lib/plan-catalog';
import { FREE_TIER, freeUseList } from '../src/lib/free-tier';
import { MODULE_ADDON_CATALOG, addonModulesMonthlyTry, addonOffersForPlan, heldAddons } from '../src/lib/module-addons';
import { ownerModuleKeys } from '../src/lib/plan-modules';
import { PLAN_MODULES } from '../src/lib/plan-modules-catalog';
import { planCheckoutAllowed } from '../src/lib/billing/plan-availability';
import { paynkolayCheckoutAmounts, type AdminPlanRow } from '../src/lib/subscription-plans';
import { planIncludes, suggestPlanFor } from '../src/lib/plan-offer';
import {
  businessLimitMessage,
  extraBusinessCheckoutHref,
  isBusinessLimitReached,
  ownerBusinessLimitFrom,
  type EntryPlan,
} from '../src/lib/plan-limits';
import { LEGACY_PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { GENEL_ROW, planRow, salePlans } from './fixtures/sale-plans';

/** What the 14-day trial switches on: every module but Google replies (prisma defaults, §5.2). */
const TRIAL_MODULES = PLAN_MODULES.map((m) => m.key).filter((k) => k !== 'googleReviews');

describe('the plans on sale', () => {
  it('Standart, Premium and Franchise; Genel, Başlangıç and Büyüme are off sale', () => {
    assert.deepEqual(
      PLAN_CATALOG.map((p) => [p.nameTr, p.nameEn, p.isFeatured, p.contactSales]),
      [
        ['Standart', 'Standard', false, false],
        ['Premium', 'Premium', true, false],
        ['Franchise', 'Franchise', false, true],
      ],
    );
    assert.deepEqual([...RETIRED_PLAN_MATCH_NAMES].sort(), ['general', 'growth', 'starter']);
    assert.ok(isFreeBasePlanRow(GENEL_ROW));
    for (const p of PLAN_CATALOG) assert.equal(isFreeBasePlanRow(planRow(p.key)), false, p.key);
  });

  it('charges: plan, further businesses, ten months for a year', () => {
    const standard = planRow('standard');
    const premium = planRow('premium');
    assert.deepEqual(paynkolayCheckoutAmounts(standard), { monthlyTry: 600, yearlyTry: 6000 });
    assert.deepEqual(paynkolayCheckoutAmounts(standard, 1), { monthlyTry: 1100, yearlyTry: 11000 });
    assert.deepEqual(paynkolayCheckoutAmounts(standard, 9), { monthlyTry: 5100, yearlyTry: 51000 });
    assert.equal(paynkolayCheckoutAmounts(standard, 10), null, 'eleven businesses are a Franchise meeting');
    assert.deepEqual(paynkolayCheckoutAmounts(premium), { monthlyTry: 900, yearlyTry: 9000 });
    assert.deepEqual(paynkolayCheckoutAmounts(premium, 2), { monthlyTry: 1900, yearlyTry: 19000 });
    assert.equal(paynkolayCheckoutAmounts(planRow('scale')), null);
    const usd = PLAN_CATALOG.map((p) => [p.priceUsd, p.priceYearlyUsd, p.extraBusinessPriceUsd]);
    assert.deepEqual(usd, [[12, 120, 10], [18, 180, 10], [0, 0, null]]);
  });

  it('Premium is exactly what the trial opens; Standart has staff hours too', () => {
    assert.deepEqual([...ownerModuleKeys(planRow('premium').moduleKeys, [])].sort(), [...TRIAL_MODULES].sort());
    assert.deepEqual(
      [...ownerModuleKeys(planRow('standard').moduleKeys, [])].sort(),
      ['attendance', 'externalPlatforms', 'menu', 'surveys'],
    );
    const [standard] = salePlans('tr');
    assert.ok(planIncludes(standard, 'attendance'), 'staff hours come with every plan');
    assert.ok(!planRow('standard').moduleKeys.includes('attendance'), 'and are never listed in module_keys');
  });

  it('bullets name no price and no plan is called the most popular', () => {
    for (const p of PLAN_CATALOG) {
      const copy = [p.descriptionTr, p.descriptionEn, ...p.featuresTr, ...p.featuresEn].join('\n');
      assert.doesNotMatch(copy, /₺|\$|\bTL\b|en çok tercih|most popular|en ucuz|cheapest/i, p.key);
      assert.equal(p.featuresTr.length, p.featuresEn.length, p.key);
    }
  });

  it('suggestion: Premium for who uses the card or AI, otherwise Standart', () => {
    const plans = salePlans('tr');
    assert.equal(suggestPlanFor(plans, [])?.id, 'standard');
    assert.equal(suggestPlanFor(plans, ['menu', 'surveys', 'attendance'])?.id, 'standard');
    for (const m of ['loyalty', 'pulseAi', 'aiAnalytics']) assert.equal(suggestPlanFor(plans, [m])?.id, 'premium', m);
  });
});

describe('single modules are not sold any more', () => {
  it('a new module is never offered, on a new plan or on an old one', () => {
    const starter = LEGACY_PLAN_CATALOG.find((p) => p.key === 'starter')!;
    const rows = [planRow('standard'), planRow('premium'), GENEL_ROW, { ...GENEL_ROW, ...starter, id: 'starter' } as AdminPlanRow];
    for (const row of rows) assert.deepEqual(addonOffersForPlan(row, MODULE_ADDON_CATALOG, []), [], row.nameEn);
  });

  it('a Genel subscriber renews what they have at the same price', () => {
    const sub = { status: 'active', source: 'paynkolay', subscriptionPlanId: 'genel', addonModules: ['loyalty', 'pulseAi'] };
    const held = heldAddons(sub, 'genel');
    const offers = addonOffersForPlan(GENEL_ROW, MODULE_ADDON_CATALOG, held);
    assert.deepEqual(offers.map((o) => o.key), ['pulseAi', 'loyalty']);
    const monthly = addonModulesMonthlyTry(offers, held);
    assert.equal(monthly, 548);
    // Two modules and one extra business, as before 2026-12-24.
    assert.deepEqual(paynkolayCheckoutAmounts(GENEL_ROW, 1, monthly), { monthlyTry: 1047, yearlyTry: 10470 });
    assert.equal(paynkolayCheckoutAmounts(GENEL_ROW, 0, 0)?.monthlyTry, null, 'nothing held, nothing to pay');
    // The add-ons stay with the old plan: a new one does not carry them.
    assert.deepEqual(heldAddons(sub, 'premium'), []);
  });

  it('an off-sale plan is payable only for its own running subscriber', () => {
    const genel = { id: 'genel', isActive: false };
    assert.equal(planCheckoutAllowed({ id: 'standard', isActive: true }, null), true);
    assert.equal(planCheckoutAllowed(genel, null), false);
    assert.equal(planCheckoutAllowed(genel, { subscriptionPlanId: 'genel', status: 'active' }), true);
    assert.equal(planCheckoutAllowed(genel, { subscriptionPlanId: 'genel', status: 'past_due' }), true);
    assert.equal(planCheckoutAllowed(genel, { subscriptionPlanId: 'genel', status: 'expired' }), false);
    assert.equal(planCheckoutAllowed(genel, { subscriptionPlanId: 'starter', status: 'active' }), false);
  });
});

describe('free use', () => {
  const entry = planRow('standard') as EntryPlan;
  const limitFor = (businessCount: number) =>
    ownerBusinessLimitFrom({ sub: null, userPlan: 'free', businessCount, entryPlan: entry })!;

  it('is not a plan: no module, no price, one list for every surface', () => {
    assert.deepEqual(FREE_TIER.moduleKeys, []);
    assert.equal(FREE_TIER.nameTr, 'Ücretsiz kullanım');
    assert.equal(FREE_TIER.nameEn, 'Free use');
    assert.equal(FREE_TIER.featuresTr.length, FREE_TIER.featuresEn.length);
    assert.match(freeUseList('tr'), /^işletmeleriniz açık kalır; sınırsız .*; Google yorum sayfasına/);
    assert.match(freeUseList('en'), /^your businesses stay open; unlimited .*; Google profile check/);
  });

  it('one business: a second one is the first plan for both', () => {
    const limit = limitFor(1);
    assert.equal(limit.maxBusinesses, 1);
    assert.equal(limit.extra?.next, 1);
    assert.equal(extraBusinessCheckoutHref(limit, 'tr'), '/api/billing/paynkolay/checkout?planId=standard&cycle=monthly&locale=tr&extra=1');
    assert.equal(
      businessLimitMessage(limit, 'tr'),
      'İşletmeniz ücretsiz kullanımda açık kalır; yeni işletme eklemek için paket gerekir. Standart paketi 2 işletme için aylık 1.100 TL, kartla ödersiniz.',
    );
  });

  it('three businesses: all stay open; a fourth is the plan for four', () => {
    const limit = limitFor(3);
    assert.equal(limit.maxBusinesses, 3);
    assert.equal(isBusinessLimitReached(2, limit.maxBusinesses), false);
    assert.equal(isBusinessLimitReached(3, limit.maxBusinesses), true);
    assert.equal(limit.extra?.next, 3);
    assert.match(businessLimitMessage(limit, 'tr'), /^İşletmeleriniz .* 4 işletme için aylık 2\.100 TL/);
    assert.match(businessLimitMessage(limit, 'en'), /The Standard plan is 2,100 TL a month for 4 businesses/);
  });

  it('beyond the card limit: a Franchise meeting', () => {
    const limit = limitFor(10);
    assert.equal(limit.maxBusinesses, 10);
    assert.equal(limit.extra, null);
    assert.match(businessLimitMessage(limit, 'tr'), /Franchise görüşmesi/);
  });
});

describe('admin', () => {
  const read = (path: string) => readFileSync(new URL(`../src/app/api/admin/${path}`, import.meta.url), 'utf8');

  it('a card plan cannot be created or put on sale without a lira price', () => {
    assert.match(read('plans/route.ts'), /Kartla ödenen paket için aylık TL fiyatı zorunlu/);
    assert.match(read('plans/[id]/route.ts'), /nextActive && !nextContact && nextProvider === 'paynkolay' && !\(nextPriceTry > 0\)/);
  });

  it('the member billing list keeps the owner\u2019s own off-sale plan', () => {
    assert.match(read('members/[id]/billing/route.ts'), /OR: \[\{ isActive: true \}, \{ billingSubscriptions: \{ some: \{ userId \} \} \}\]/);
  });
});
