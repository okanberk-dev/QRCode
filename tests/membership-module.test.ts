/**
 * Staff hours come with every paid membership (user decision, 2026-12-22):
 * open in the trial and with any active subscription, closed only on free use,
 * never sold alone (MEMBERSHIP_MODULES, CLAUDE.md §15.2, §68).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MEMBERSHIP_MODULES, PLAN_MODULES, isMembershipModule } from '../src/lib/plan-modules-catalog';
import { MODULE_ADDON_CATALOG, addonOffersForPlan } from '../src/lib/module-addons';
import { FREE_TIER } from '../src/lib/free-tier';
import { ownerModuleKeys } from '../src/lib/plan-modules';
import { buildModuleOverview, moduleSource, type ModuleOverviewInput, type OverviewPlan } from '../src/lib/module-overview';
import { resolveModuleLock, type ModuleLockInput } from '../src/lib/plan-upsell';
import { buildModuleBasket } from '../src/lib/module-basket';
import { salePlans } from './fixtures/sale-plans';

const NOW = new Date('2026-12-22T09:00:00Z');

const PLANS: OverviewPlan[] = salePlans('tr');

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
  currentPlan: { id: 'genel', name: 'Genel', priceTry: 0, moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay' },
});

describe('membership module: what opens it', () => {
  it('every subscription brings it, free use does not', () => {
    assert.deepEqual([...MEMBERSHIP_MODULES], ['attendance']);
    assert.ok(MEMBERSHIP_MODULES.every((k) => PLAN_MODULES.some((m) => m.key === k)));
    assert.ok(isMembershipModule('attendance') && !isMembershipModule('menu'));
    assert.ok(ownerModuleKeys([], ['externalPlatforms']).includes('attendance'));
    assert.ok(ownerModuleKeys(['menu'], null).includes('attendance'));
    assert.ok(!(FREE_TIER.moduleKeys as readonly string[]).includes('attendance'));
  });

  it('is never sold alone, not even with a price typed in by mistake', () => {
    const priced = MODULE_ADDON_CATALOG.map((r) => (r.key === 'attendance' ? { ...r, priceTry: 50, priceUsd: 1, isActive: true } : r));
    const offers = addonOffersForPlan({ moduleKeys: [], modulesManaged: true, paymentProvider: 'paynkolay' }, priced, ['attendance', 'loyalty']);
    assert.deepEqual(offers.map((o) => o.key), ['loyalty']);
  });
});

describe('membership module on the Modüller page', () => {
  it('trial: on, and every plan keeps it', () => {
    const row = attendance(overview({ user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 86_400_000) } }));
    assert.equal(row.status, 'trial');
    assert.equal(row.everyPlan, true);
    assert.equal(row.note, 'Deneme bitince paketlerin hepsinde açık kalır.');
    assert.equal(moduleSource(row), 'trial');
  });

  it('free use: closed, the cheapest plan opens it, no price of its own', () => {
    const row = attendance(overview({}));
    assert.equal(row.status, 'locked');
    assert.equal(row.priceLabel, null);
    assert.equal(row.note, 'Paketlerin hepsinde var.');
    const en = attendance(overview({ locale: 'en', plans: salePlans('en') }));
    assert.equal(en.note, 'Included in every plan.');
  });

  it('a running Genel subscription includes it', () => {
    const row = attendance(overview(cardOnGenel(['externalPlatforms'])));
    assert.equal(row.status, 'included');
    assert.equal(row.cta, null);
    assert.equal(moduleSource(row), 'plan');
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
      currentPlan: { id: 'old', name: 'Eski', priceTry: 0, moduleKeys: [], modulesManaged: false, paymentProvider: 'manual' },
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

  it('locked page: the cheapest plan opens it, a team member asks the owner, a payer writes to us', () => {
    const upgrade = lock({});
    assert.equal(upgrade.kind === 'upgrade' && upgrade.planName, 'Standart');
    assert.equal(lock({ role: 'team' }).kind, 'ask_owner');
    assert.deepEqual(lock({ role: 'viewer' }), { kind: 'hidden' });
    assert.deepEqual(lock({ enabled: true }), { kind: 'none' });
    const paying = { id: 'genel', moduleKeys: [], modulesManaged: true, status: 'active' };
    assert.deepEqual(lock({ ownerPlan: paying }), { kind: 'contact' });
    assert.equal(lock({ ownerPlan: { ...paying, status: 'expired' } }).kind, 'upgrade');
  });

  it('no plan is said to turn it off', () => {
    const basket = buildModuleBasket({
      plans: salePlans('tr'),
      ownedBusinesses: 1,
      modulesOn: ['loyalty', 'attendance'],
      running: false,
      afterTrial: true,
      review: false,
      locale: 'tr',
    })!;
    assert.deepEqual(basket.options.map((o) => o.turnsOff), [['loyalty'], []]);
  });
});
