import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODULE_SWITCH_SELECT,
  PLAN_MODULES,
  businessesInUse,
  moduleSwitchCounts,
  modulesOnInUse,
} from '../src/lib/plan-modules-catalog';
import { moduleSource } from '../src/lib/module-overview';
import { applyLifecycleRules, type LifecycleApplyParams, type LifecycleIo } from '../src/lib/lifecycle-email-rules';
import type { MailPlan } from '../src/lib/email/plan-offer-mail';

/** Module switches as the panel, the billing card and the mails read them (CLAUDE.md §15.2). */

const off = Object.fromEntries(PLAN_MODULES.map((m) => [m.field, false]));

test('the switch select covers every module', () => {
  assert.deepEqual(Object.keys(MODULE_SWITCH_SELECT).sort(), PLAN_MODULES.map((m) => m.field).sort());
});

test('paused businesses do not count, unless every business is paused', () => {
  const active = { ...off, isActive: true, menuEnabled: false };
  const paused = { ...off, isActive: false, menuEnabled: true };
  assert.deepEqual(businessesInUse([active, paused]), [active]);
  assert.deepEqual(modulesOnInUse([active, paused]), []);
  assert.deepEqual(modulesOnInUse([paused]), ['menu']);
  assert.deepEqual(businessesInUse([]), []);
});

test('per module counts and the "on somewhere" list', () => {
  const a = { ...off, isActive: true, menuEnabled: true, loyaltyEnabled: true };
  const b = { ...off, isActive: true, menuEnabled: true };
  assert.deepEqual(moduleSwitchCounts([a, b]), { menu: 2, loyalty: 1 });
  assert.deepEqual(modulesOnInUse([a, b]), ['menu', 'loyalty']);
});

test('admin source of a module row', () => {
  assert.equal(moduleSource({ status: 'included' }), 'plan');
  assert.equal(moduleSource({ status: 'addon' }), 'addon');
  assert.equal(moduleSource({ status: 'trial' }), 'trial');
  assert.equal(moduleSource({ status: 'switched_off', offFrom: 'included' }), 'plan');
  assert.equal(moduleSource({ status: 'active' }), 'none');
  assert.equal(moduleSource({ status: 'locked' }), 'none');
});

test('free Genel owner: the upgrade mail never offers a module that is already switched on', async () => {
  const now = new Date('2027-03-10T09:00:00Z');
  const genel: MailPlan = {
    id: 'genel',
    name: 'Genel',
    moduleKeys: [],
    modulesManaged: true,
    maxBusinesses: 1,
    sortOrder: 0,
    priceMonthly: 0,
    tryPrices: { monthly: 0, listMonthly: 0, yearlyTotal: 0, yearlyMonthly: 0 },
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 },
    paymentProvider: 'paynkolay',
    checkout: { monthlyTry: 0, yearlyTry: 0 },
    freeBase: true,
    features: [],
    isFeatured: true,
  } as unknown as MailPlan;
  const prices = [
    { key: 'pulseAi', monthlyTry: 249, monthlyUsd: 5 },
    { key: 'loyalty', monthlyTry: 299, monthlyUsd: 6 },
  ];

  async function offered(modulesOn: string[]): Promise<string | null | undefined> {
    let moduleKey: string | null | undefined = null;
    const io: Partial<LifecycleIo> = {
      alreadySent: async () => false,
      recordSent: async () => {},
      notifyOps: async () => {},
      sendQrNotDownloaded: async () => true,
      sendFirstFeedbackTips: async () => true,
      sendUpgradeSuggestion: async (p) => {
        moduleKey = p.offer?.moduleKey;
        return true;
      },
    };
    const user: LifecycleApplyParams['user'] = {
      id: 'owner1',
      email: 'owner@example.test',
      name: 'Ayşe',
      plan: 'free',
      locale: 'tr',
      createdAt: new Date('2026-12-01T09:00:00Z'),
      subscription: null,
      businessCount: 1,
      modulesOn,
    };
    await applyLifecycleRules({
      user,
      restaurant: { id: 'r1', name: 'Kadıköy', qrGenerationCount: 3, qrFirstDownloadAt: new Date('2026-12-02T09:00:00Z'), feedbackCount: 120 },
      now,
      appUrl: 'https://www.buaze.com',
      loadPlans: async () => [genel],
      loadModulePrices: async () => prices,
      io,
    });
    return moduleKey;
  }

  assert.equal(await offered([]), 'pulseAi');
  assert.equal(await offered(['pulseAi']), 'loyalty', 'Pulse AI switched on by an admin: the next module');
  assert.equal(await offered(['pulseAi', 'loyalty']), null, 'both on: no mail');
});
