import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountState } from '../src/components/dashboard/modules/account-state';
import { buildModuleOverview, type ModuleOverviewInput } from '../src/lib/module-overview';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { salePlans } from './fixtures/sale-plans';

/** The first lines of the Modüller page say something true for every kind of account (CLAUDE.md §15.2). */

const NOW = new Date('2026-12-24T09:00:00Z');
const DAY = 86_400_000;

const sub = (id: string, name: string, over: object = {}): Partial<ModuleOverviewInput> => ({
  user: { plan: 'monthly', trialEndsAt: null },
  subscription: {
    plan: 'monthly',
    status: 'active',
    source: 'paynkolay',
    subscriptionPlanId: id,
    billingCycle: 'monthly',
    extraBusinesses: 0,
    addonModules: [],
    ...over,
  },
  currentPlan: { id, name, priceTry: 600, moduleKeys: ['menu'], modulesManaged: true, paymentProvider: 'paynkolay' },
});

function state(over: Partial<ModuleOverviewInput> = {}, locale: 'tr' | 'en' = 'tr') {
  const overview = buildModuleOverview({
    locale,
    role: 'owner',
    user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 5 * DAY) },
    subscription: null,
    currentPlan: null,
    plans: salePlans(locale),
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    review: false,
    now: NOW,
    ...over,
  });
  return accountState(overview, locale);
}

test('trial: days left, what is on, and that the account stays open without a plan', () => {
  const s = state();
  assert.equal(s.title, 'Deneme sürenizin bitmesine 5 gün var');
  assert.match(s.body, /^Google yanıtları dışında bütün modüller şu an açık\./);
  assert.match(s.body, /ücretsiz kullanımla açık kalır/);
  assert.equal(s.action, null, 'the plans are on the page');
  // A module switched off by hand: the page does not say everything is on.
  assert.doesNotMatch(state({ switchCoverage: { total: 1, on: { menu: 1 } } }).body, /şu an açık/);
  assert.equal(state({ user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + DAY) } }, 'en').title, '1 day left in your trial');
});

test('free use, card plan, old plan, failed payment and contract', () => {
  assert.equal(state({ user: { plan: 'free', trialEndsAt: null } }).title, 'Hesabınız ücretsiz kullanımda');
  assert.equal(state(sub('standard', 'Standart')).title, 'Paketiniz: Standart');
  assert.doesNotMatch(state(sub('standard', 'Standart')).body, /artık satılmıyor/);
  assert.match(state(sub('genel', 'Genel')).body, /artık satılmıyor, ama sizde aynı fiyatla sürer/);
  assert.equal(state(sub('standard', 'Standart', { status: 'past_due' })).action, 'billing');
  assert.equal(state(sub('scale', 'Franchise', { source: 'manual' })).action, 'write');
  const paidEarly = state({ ...sub('standard', 'Standart'), user: { plan: 'monthly', trialEndsAt: new Date(NOW.getTime() + 3 * DAY) } });
  assert.match(paidEarly.body, /bitmesine 3 gün var/);
});

test('more businesses than the card plans cover: a meeting', () => {
  assert.equal(state({ ownedBusinesses: 12 }).action, 'meeting');
});

test('team members read who manages the plan, with nothing to press', () => {
  for (const over of [{}, { user: { plan: 'free', trialEndsAt: null } }, sub('standard', 'Standart')] as Partial<ModuleOverviewInput>[]) {
    const s = state({ ...over, role: 'team' });
    assert.match(s.body, /Paketi ve ödemeyi işletme sahibi yönetir\.$/);
    assert.equal(s.action, null);
  }
});
