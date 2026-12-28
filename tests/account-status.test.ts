import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { accountStanding, type AccountStatusInput } from '../src/lib/account-status';
import { needsPackage } from '../src/lib/admin-billing-rules';
import { buildModuleOverview } from '../src/lib/module-overview';
import { accountState } from '../src/components/dashboard/modules/account-state';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { readAccount } from '../src/hooks/useMarketingAuth';
import { salePlans } from './fixtures/sale-plans';

/** One answer for "what does this account stand on" (CLAUDE.md §15.2). */

const NOW = new Date('2026-12-28T09:00:00Z');
const later = new Date(NOW.getTime() + 5 * 86_400_000);
const earlier = new Date(NOW.getTime() - 86_400_000);

type Sub = NonNullable<AccountStatusInput['subscription']>;
const sub = (over: Partial<Sub> = {}): Sub => ({ plan: 'monthly', status: 'active', source: 'paynkolay', subscriptionPlanId: 'standard', ...over });
const status = (plan: string | null, subscription: Sub | null = null, trialEndsAt: Date | null = null) =>
  accountStanding({ user: { plan, trialEndsAt }, subscription, now: NOW }).status;

test('accounts without a subscription row', () => {
  assert.equal(status('trial', null, later), 'trial');
  assert.equal(status('trial'), 'trial', 'no end date stored: the panel keeps it open');
  assert.equal(status('trial', null, earlier), 'none');
  assert.equal(status('free'), 'free');
  assert.equal(status('expired'), 'none');
  assert.equal(status('team'), 'none');
  // The reported case: "Yıllık" set by hand, no package anywhere.
  assert.equal(status('yearly'), 'unassigned');
  assert.equal(status('monthly'), 'unassigned');
  assert.equal(status('enterprise'), 'unassigned');
});

test('accounts with a subscription row', () => {
  assert.equal(status('monthly', sub()), 'card');
  assert.equal(status('monthly', sub({ status: 'past_due' })), 'past_due');
  assert.equal(status('yearly', sub({ source: 'manual' })), 'contract');
  assert.equal(status('yearly', sub({ source: 'manual', subscriptionPlanId: null })), 'unassigned');
  assert.equal(status('yearly', sub({ status: 'canceled' })), 'none');
  assert.equal(status('monthly', sub({ status: 'expired' })), 'none');
  assert.equal(status('free', sub({ status: 'expired' })), 'free', 'free use wins over a row that ended');
  assert.equal(status('free', sub()), 'card', 'a running package wins over the label');
  assert.equal(status('free', sub({ plan: 'free', source: 'manual', subscriptionPlanId: null })), 'free');
  assert.equal(status('trial', sub({ plan: 'trial', source: 'manual', subscriptionPlanId: null }), later), 'trial');
});

const overviewOf = (locale: 'tr' | 'en' = 'tr') =>
  buildModuleOverview({
    locale,
    role: 'owner',
    user: { plan: 'yearly', trialEndsAt: null },
    subscription: null,
    currentPlan: null,
    plans: salePlans(locale),
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    switchCoverage: { total: 1, on: { googleReviews: 1, pulseAi: 1, aiAnalytics: 1, menu: 1, surveys: 1, loyalty: 1, externalPlatforms: 1, attendance: 1 } },
    review: false,
    now: NOW,
  });

test('Modüller: an account without a package says so, and every plan names what it would turn off', () => {
  const o = overviewOf();
  assert.equal(o.account, 'unassigned');
  assert.equal(o.planName, null);
  assert.ok(o.rows.every((r) => r.status === 'active'), 'on, but in no plan');
  const top = accountState(o, 'tr');
  assert.equal(top.title, 'Paket atanmamış');
  assert.match(top.body, /ekibimiz açtı/);
  assert.equal(accountState(overviewOf('en'), 'en').title, 'No plan assigned');

  const off = Object.fromEntries(o.basket!.options.map((p) => [p.planId, p.turnsOff]));
  assert.deepEqual(off.standard, ['googleReviews', 'pulseAi', 'aiAnalytics', 'loyalty']);
  assert.deepEqual(off.premium, ['googleReviews']);
});

test('every page takes the standing from the same function', () => {
  for (const file of [
    'src/app/api/billing/summary/route.ts',
    'src/app/api/billing/plan-context/route.ts',
    'src/app/api/auth/me/route.ts',
    'src/app/api/user/profile/route.ts',
    'src/lib/module-overview.ts',
  ]) {
    assert.match(readFileSync(file, 'utf8'), /accountStanding\(\{/, file);
  }
});

test('the pricing page gets the modules a plan could turn off', () => {
  const base = { role: 'restaurant_owner', plan: 'yearly', businessCount: 1 };
  assert.deepEqual(readAccount({ ...base, modulesOn: ['loyalty', 'menu', 'x'] })?.modulesOn, ['menu', 'loyalty']);
  assert.deepEqual(readAccount(base)?.modulesOn, []);
});

test('admin: "Aylık" / "Yıllık" needs a package', () => {
  const next = (plan: string, subscriptionPlanId: string | null = null, s = 'active') => ({ plan, status: s, subscriptionPlanId });
  assert.equal(needsPackage(next('yearly'), null), true);
  assert.equal(needsPackage(next('monthly'), { plan: 'trial', subscriptionPlanId: null }), true);
  assert.equal(needsPackage(next('yearly'), { plan: 'yearly', subscriptionPlanId: 'standard' }), true, 'unlinking the package');
  assert.equal(needsPackage(next('yearly', 'standard'), null), false);
  assert.equal(needsPackage(next('yearly', null, 'canceled'), null), false);
  assert.equal(needsPackage(next('trial'), null), false);
  assert.equal(needsPackage(next('free'), null), false);
  // An account that is already like that can still be edited (address, note).
  assert.equal(needsPackage(next('yearly'), { plan: 'yearly', subscriptionPlanId: null }), false);
});
