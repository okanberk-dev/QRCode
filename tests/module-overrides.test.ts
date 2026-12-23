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
import { afterLapseSentence, STAFF_HOURS_LAPSE } from '../src/lib/free-tier';
import { lostModulesLine, planFit } from '../src/lib/billing/owner-plan-view';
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
    'Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tek işletme ve yalnız Google yönlendirmesi. Sadakat kartı, siz ekleyene kadar kapanır. Verileriniz silinmez.',
  );
  assert.equal(
    afterLapseSentence(1, 'en', { closing: ['menu', 'pulseAi'], kept: ['externalPlatforms'] }),
    'If you do not pay, your account continues on the free General plan: one business. The menu and Pulse AI will turn off until you add them one by one. Your data is not deleted.',
  );
  assert.equal(
    afterLapseSentence(3, 'tr', { closing: [], kept: [] }),
    "Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tüm işletmeleriniz açık kalır, yorumlar yalnız Google'a yönlendirilir. Yeni işletme eklemek ücretlidir. Verileriniz silinmez.",
  );
});

test('lapse sentence: staff hours and Google replies are never "added one by one"', () => {
  assert.equal(
    afterLapseSentence(1, 'tr', { closing: ['loyalty', 'menu', 'attendance'], kept: ['externalPlatforms'] }),
    'Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tek işletme. Menü ve sadakat kartı, tek tek ekleyene kadar kapanır. Mesai takibi ücretsiz pakette kapanır; herhangi bir modül ya da ek işletme eklediğinizde yeniden açılır. Verileriniz silinmez.',
  );
  for (const locale of ['tr', 'en'] as const) {
    for (const closing of [['attendance'], ['googleReviews'], ['googleReviews', 'attendance']]) {
      const text = afterLapseSentence(1, locale, { closing, kept: [] });
      assert.doesNotMatch(text, /ekleyene kadar|until you add/, text);
      assert.equal(text.includes(STAFF_HOURS_LAPSE[locale]), closing.includes('attendance'));
    }
    // Nothing known: every trial module, staff hours included.
    assert.ok(afterLapseSentence(1, locale).includes(STAFF_HOURS_LAPSE[locale]));
  }
});

test('plan picker: Genel turns off what is on, except kept add-ons and pins', () => {
  const usage = { businessCount: 1, loyaltyMembers: 12, publishedMenus: 1, activeSurveys: 0 };
  const genel = { moduleKeys: [], maxBusinesses: 1, freeBase: true };
  const fit = planFit(genel, usage, { on: ['pulseAi', 'menu', 'loyalty', 'surveys'], keptAddons: ['pulseAi'], pinned: ['surveys'] });
  assert.deepEqual(fit.lostModules, [
    { key: 'menu', count: 1 },
    { key: 'loyalty', count: 12 },
  ]);
  assert.equal(lostModulesLine(fit.lostModules, 'tr'), 'Bu pakette kapanır: Dijital menü (1 yayında), Sadakat kartı (12 üye)');
  const ai = planFit(genel, usage, { on: ['aiAnalytics'] });
  assert.equal(lostModulesLine(ai.lostModules, 'tr'), 'Bu pakette kapanır: AI analitik');
  // A plan that does not manage modules changes nothing.
  assert.deepEqual(planFit({ moduleKeys: [], maxBusinesses: null }, usage, { on: ['menu'] }).lostModules, []);
});

test('Modüller: a switch pinned on is not temporary under a managed package', () => {
  const plan = { id: 'starter', name: 'Başlangıç', moduleKeys: ['menu'], modulesManaged: true, paymentProvider: 'paynkolay', isActive: true };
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
