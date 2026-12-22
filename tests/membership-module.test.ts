/**
 * Staff hours come with every paid membership (user decision, 2026-12-22):
 * open in the trial and with any active subscription, closed only on the free
 * plan, never sold alone (MEMBERSHIP_MODULES, CLAUDE.md §15.2, §68).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MEMBERSHIP_MODULES, PLAN_MODULES, isMembershipModule } from '../src/lib/plan-modules-catalog';
import { MODULE_ADDON_CATALOG, addonOffersForPlan, moduleAddonPrices } from '../src/lib/module-addons';
import { FREE_TIER } from '../src/lib/free-tier';
import { ownerModuleKeys } from '../src/lib/plan-modules';
import { buildModuleOverview, moduleSource, type ModuleOverviewInput, type OverviewPlan } from '../src/lib/module-overview';
import { resolveModuleLock, type ModuleLockInput } from '../src/lib/plan-upsell';
import { planFit } from '../src/lib/billing/owner-plan-view';
import { freePlanBannerCopy } from '../src/lib/free-plan-banner';
import { PLAN_CATALOG } from '../src/lib/plan-catalog';

const NOW = new Date('2026-12-22T09:00:00Z');

const PLANS: OverviewPlan[] = PLAN_CATALOG.map((c) => ({
  id: c.key,
  name: c.nameTr,
  moduleKeys: [...c.moduleKeys],
  modulesManaged: true,
  maxBusinesses: c.maxBusinesses,
  sortOrder: c.sortOrder,
  priceMonthly: c.priceUsd,
  tryPrices: {
    monthly: c.priceTry,
    listMonthly: c.priceTry,
    yearlyTotal: c.priceYearlyTry,
    yearlyMonthly: Math.round(c.priceYearlyTry / 12),
  },
  discount: { active: false, type: null, value: null, label: '', discountedMonthly: c.priceUsd },
  paymentProvider: c.contactSales ? 'manual' : 'paynkolay',
  checkout: c.contactSales ? null : { monthlyTry: c.priceTry, yearlyTry: c.priceYearlyTry },
  contactSales: c.contactSales,
  freeBase: c.key === 'genel',
  extraBusiness:
    c.maxExtraBusinesses && c.maxExtraBusinesses > 0
      ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
      : null,
}));

function overview(over: Partial<ModuleOverviewInput>) {
  return buildModuleOverview({
    locale: 'tr',
    role: 'owner',
    user: { plan: 'free', trialEndsAt: null },
    subscription: null,
    currentPlan: null,
    plans: PLANS,
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    review: false,
    now: NOW,
    ...over,
  });
}

const attendance = (o: ReturnType<typeof overview>) => o.rows.find((r) => r.key === 'attendance')!;

const cardOnGenel = (addonModules: string[]): Partial<ModuleOverviewInput> => ({
  user: { plan: 'monthly', trialEndsAt: null },
  subscription: {
    plan: 'monthly',
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: 'genel',
    billingCycle: 'monthly',
    extraBusinesses: 0,
    addonModules,
  },
  currentPlan: { id: 'genel', name: 'Genel', moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay', isActive: true },
});

describe('membership module: what opens it', () => {
  it('every subscription brings it, the free plan does not', () => {
    assert.deepEqual([...MEMBERSHIP_MODULES], ['attendance']);
    assert.ok(MEMBERSHIP_MODULES.every((k) => PLAN_MODULES.some((m) => m.key === k)));
    assert.ok(isMembershipModule('attendance') && !isMembershipModule('menu'));
    assert.ok(ownerModuleKeys([], ['externalPlatforms']).includes('attendance'));
    assert.ok(ownerModuleKeys(['menu'], null).includes('attendance'));
    assert.ok(!(FREE_TIER.moduleKeys as readonly string[]).includes('attendance'));
  });

  it('is never sold alone, not even with a price typed in by mistake', () => {
    const priced = MODULE_ADDON_CATALOG.map((r) => (r.key === 'attendance' ? { ...r, priceTry: 50, priceUsd: 1, isActive: true } : r));
    assert.ok(!moduleAddonPrices(priced).some((p) => p.key === 'attendance'));
    const offers = addonOffersForPlan({ moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay' }, priced);
    assert.ok(offers.length > 0 && !offers.some((o) => o.key === 'attendance'));
  });
});

describe('membership module on the Modüller page', () => {
  it('trial: on, and any module keeps it', () => {
    const row = attendance(overview({ user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 86_400_000) } }));
    assert.equal(row.status, 'trial');
    assert.equal(row.membership, true);
    assert.match(row.note ?? '', /^Deneme bitince ücretli her üyelikte dahildir\. Herhangi bir modül eklemeniz yeter; en uygunu Google dışı platformlar, aylık ₺\s?99\.$/);
    assert.deepEqual(row.cta, { kind: 'plans', label: 'Modülleri gör', href: '/tr/dashboard/modules' });
    assert.equal(moduleSource(row), 'trial');
  });

  it('free plan: closed, with the cheapest way in', () => {
    const row = attendance(overview({}));
    assert.equal(row.status, 'locked');
    assert.equal(row.priceLabel, null);
    assert.match(row.note ?? '', /^Ücretli her üyelikte dahildir\. .*Google dışı platformlar, aylık ₺\s?99\.$/);
    const en = attendance(overview({ locale: 'en' }));
    assert.match(en.note ?? '', /comes with every paid membership.*Non-Google platforms, \$2\/mo/);
  });

  it('any card payment on Genel includes it', () => {
    const o = overview(cardOnGenel(['externalPlatforms']));
    assert.equal(attendance(o).status, 'included');
    assert.equal(attendance(o).cta, null);
    assert.equal(moduleSource(attendance(o)), 'plan');
    // It is not in the basket: nothing to pick or pay.
    assert.ok(o.basket && !o.basket.items.some((i) => i.key === 'attendance'));
  });

  it('a contract without its own module list includes it too; a switch turned off by hand says so', () => {
    const manual: Partial<ModuleOverviewInput> = {
      user: { plan: 'enterprise', trialEndsAt: null },
      subscription: {
        plan: 'enterprise',
        status: 'active',
        source: 'manual',
        subscriptionPlanId: 'old',
        billingCycle: 'yearly',
        extraBusinesses: 0,
        addonModules: [],
      },
      currentPlan: { id: 'old', name: 'Eski', moduleKeys: [], modulesManaged: false, paymentProvider: 'manual' },
      enabledModules: ['menu'],
    };
    assert.equal(attendance(overview(manual)).status, 'included');
    const off = attendance(overview({ ...manual, switchCoverage: { total: 2, on: { menu: 2 } } }));
    assert.equal(off.status, 'switched_off');
    assert.equal(off.offFrom, 'included');
  });
});

describe('membership module: notices around it', () => {
  const lock = (over: Partial<ModuleLockInput>) =>
    resolveModuleLock({
      module: 'attendance',
      enabled: false,
      ownerPlan: null,
      isTrial: false,
      plans: PLANS,
      ownedBusinesses: 1,
      role: 'owner',
      ...over,
    });

  it('locked page: any membership opens it, a team member asks the owner, a payer writes to us', () => {
    assert.deepEqual(lock({}), { kind: 'membership' });
    assert.deepEqual(lock({ role: 'team' }), { kind: 'ask_owner', planName: null });
    assert.deepEqual(lock({ role: 'viewer' }), { kind: 'hidden' });
    assert.deepEqual(lock({ enabled: true }), { kind: 'none' });
    const paying = { id: 'genel', moduleKeys: [], modulesManaged: true, status: 'active' };
    assert.deepEqual(lock({ ownerPlan: paying }), { kind: 'contact' });
    assert.deepEqual(lock({ ownerPlan: { ...paying, status: 'expired' } }), { kind: 'membership' });
  });

  it('no plan change is said to turn it off, and the free banner never offers it', () => {
    const usage = { businessCount: 1, loyaltyMembers: 0, publishedMenus: 0, activeSurveys: 0 };
    const fit = planFit({ moduleKeys: [], maxBusinesses: 1, freeBase: true }, usage, { on: ['menu', 'attendance'] });
    assert.deepEqual(fit.lostModules.map((m) => m.key), ['menu']);
    assert.doesNotMatch(freePlanBannerCopy([], 'tr').detail ?? '', /mesai/i);
    const everythingElse = PLAN_MODULES.map((m) => m.key).filter((k) => k !== 'attendance' && k !== 'googleReviews');
    assert.equal(freePlanBannerCopy(everythingElse, 'tr').detail, null);
  });
});
