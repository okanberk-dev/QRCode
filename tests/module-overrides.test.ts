import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  modulesClosingOn,
  modulesPinnedOn,
  pinnedOnCounts,
  readModuleOverrides,
  switchesWithOverrides,
  withModuleOverrides,
} from '../src/lib/module-overrides';
import { PLAN_MODULES } from '../src/lib/plan-modules-catalog';
import { afterLapseSentence } from '../src/lib/free-tier';
import { salePlans } from './fixtures/sale-plans';
import { buildModuleOverview } from '../src/lib/module-overview';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';

/** Admin-pinned module switches (CLAUDE.md §15.2). */

const off = Object.fromEntries(PLAN_MODULES.map((m) => [m.field, false]));

test('only known keys with boolean values are read', () => {
  assert.deepEqual(readModuleOverrides({ menu: true, loyalty: false, bogus: true, pulseAi: 'yes' }), { menu: true, loyalty: false });
  assert.deepEqual(readModuleOverrides(null), {});
  assert.deepEqual(readModuleOverrides([1]), {});
});

test('pin, unpin; nothing left → null', () => {
  assert.deepEqual(withModuleOverrides(null, { menu: true }), { menu: true });
  assert.deepEqual(withModuleOverrides({ menu: true, loyalty: false }, { menu: null }), { loyalty: false });
  assert.equal(withModuleOverrides({ menu: true }, { menu: null }), null);
});

test('a plan applied later keeps pinned switches', () => {
  const sw = switchesWithOverrides(['pulseAi', 'loyalty'], { menu: true, loyalty: false });
  assert.equal(sw.menuEnabled, true, 'pinned on although not in the plan');
  assert.equal(sw.loyaltyEnabled, false, 'pinned off although in the plan');
  assert.equal(sw.pulseAiEnabled, true);
  assert.equal(sw.surveysEnabled, false);
});

test('pinned on everywhere it is on; what a reset turns off', () => {
  const a = { ...off, isActive: true, menuEnabled: true, pulseAiEnabled: true, moduleOverrides: { menu: true } };
  const b = { ...off, isActive: true, menuEnabled: true, moduleOverrides: null };
  assert.deepEqual(modulesPinnedOn([a]), ['menu']);
  assert.deepEqual(modulesPinnedOn([a, b]), [], 'on but not pinned in b');
  assert.deepEqual(pinnedOnCounts([a, b]), { menu: 1 });
  assert.deepEqual(modulesClosingOn([a], []), ['pulseAi']);
  assert.deepEqual(modulesClosingOn([a, b], []), ['pulseAi', 'menu']);
  assert.deepEqual(modulesClosingOn([a], ['pulseAi']), []);
});

test('lapse sentence names only what turns off; a pinned other-platforms switch drops "Google only"', () => {
  assert.equal(
    afterLapseSentence(1, 'tr', { closing: ['loyalty'], kept: [] }),
    "Ödeme yapmazsanız hesabınız kapanmaz: işletmeniz ücretsiz kullanımda açık kalır, yorumlar yalnız Google'a yönlendirilir. Sadakat kartı siz paket seçene kadar kapanır. Verileriniz silinmez.",
  );
  assert.equal(
    afterLapseSentence(1, 'en', { closing: ['menu', 'pulseAi'], kept: ['externalPlatforms'] }),
    'If you do not pay, your account is not closed: your business stays open on free use. The menu and Pulse AI will turn off until you choose a plan. Your data is not deleted.',
  );
  assert.equal(
    afterLapseSentence(3, 'tr', { closing: [], kept: [] }),
    "Ödeme yapmazsanız hesabınız kapanmaz: tüm işletmeleriniz ücretsiz kullanımda açık kalır, yorumlar yalnız Google'a yönlendirilir. Yeni işletme eklemek için paket gerekir. Verileriniz silinmez.",
  );
});

test('lapse sentence: staff hours are in the list, Google replies have their own sentence', () => {
  const both = afterLapseSentence(1, 'tr', { closing: ['googleReviews', 'attendance', 'menu'], kept: ['externalPlatforms'] });
  assert.match(both, /Menü ve mesai takibi siz paket seçene kadar kapanır\. Google yorumlarına panelden yanıt da kapanır\./);
  assert.doesNotMatch(afterLapseSentence(1, 'en', { closing: ['googleReviews'], kept: [] }), /until you choose/);
  // Nothing known: every trial module, staff hours included.
  assert.match(afterLapseSentence(1, 'tr'), /mesai takibi, sadakat kartı/);
});

test('plan choice: a plan turns off what is on and not in it, except pins', () => {
  const o = buildModuleOverview({
    locale: 'tr',
    role: 'owner',
    user: { plan: 'free', trialEndsAt: null },
    subscription: null,
    currentPlan: null,
    plans: salePlans('tr'),
    addonRows: [],
    ownedBusinesses: 1,
    switchCoverage: { total: 1, on: { pulseAi: 1, menu: 1, loyalty: 1, aiAnalytics: 1, attendance: 1 }, pinnedOn: { aiAnalytics: 1 } },
    review: false,
  });
  assert.deepEqual(o.basket?.options.map((p) => p.turnsOff), [['pulseAi', 'loyalty'], []]);
});

test('Modüller: a switch pinned on is not temporary under a managed package', () => {
  const plan = { id: 'starter', name: 'Başlangıç', moduleKeys: ['menu'], modulesManaged: true, paymentProvider: 'paynkolay', priceTry: 499 };
  const o = buildModuleOverview({
    locale: 'tr',
    role: 'owner',
    user: { plan: 'monthly', trialEndsAt: null },
    subscription: { plan: 'monthly', status: 'active', source: 'paynkolay', subscriptionPlanId: 'starter', billingCycle: 'monthly', extraBusinesses: 0, addonModules: [] },
    currentPlan: plan,
    plans: [],
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    switchCoverage: { total: 1, on: { menu: 1, pulseAi: 1 }, pinnedOn: { pulseAi: 1 } },
    review: false,
  });
  const pulse = o.rows.find((r) => r.key === 'pulseAi')!;
  assert.equal(pulse.status, 'active');
  assert.equal(pulse.cta, null);
  assert.equal(pulse.note, null);
});
