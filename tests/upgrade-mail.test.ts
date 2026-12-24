import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEntryTierSubscription } from '../src/lib/email/plan-offer-mail';
import { applyLifecycleRules, toMailSubscription, type LifecycleApplyParams, type LifecycleIo } from '../src/lib/lifecycle-email-rules';
import { ACTION_LABELS } from '../src/lib/audit-log-labels';
import { LEGACY_PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { salePlans } from './fixtures/sale-plans';

/**
 * Who gets the plan suggestion mail (CLAUDE.md §21.34, §15.2): owners on free
 * use or on a plan without Pulse AI and the loyalty card, never someone who
 * already has one of them.
 */

test('upgrade mail: an owner with Pulse AI or the loyalty card as a paid add-on is not an entry-tier owner', () => {
  const now = new Date('2027-03-10T09:00:00Z');
  const starter = LEGACY_PLAN_CATALOG.find((p) => p.key === 'starter')!;
  const row = (source: string, addonModules: string[]) => ({
    status: 'active',
    renewsAt: new Date('2027-04-01T09:00:00Z'),
    source,
    addonModules,
    subscriptionPlan: { id: 'starter', moduleKeys: [...starter.moduleKeys], modulesManaged: true },
  });
  assert.equal(isEntryTierSubscription(toMailSubscription(row('paynkolay', [])), now), true);
  assert.equal(isEntryTierSubscription(toMailSubscription(row('paynkolay', ['pulseAi'])), now), false);
  assert.equal(isEntryTierSubscription(toMailSubscription(row('paynkolay', ['loyalty'])), now), false);
  assert.equal(isEntryTierSubscription(toMailSubscription(row('paynkolay', ['surveys'])), now), true);
  // Add-ons count only on a card-paid subscription (same rule as the module switches).
  assert.equal(isEntryTierSubscription(toMailSubscription(row('manual', ['pulseAi'])), now), true);
  assert.equal(toMailSubscription({ ...row('paynkolay', ['pulseAi']), subscriptionPlan: null }).ownerModuleKeys, null);
});

test('upgrade mail: not sent to an owner who bought Pulse AI as an add-on', async () => {
  const starter = LEGACY_PLAN_CATALOG.find((p) => p.key === 'starter')!;
  for (const [addons, expected] of [[[], ['premium']], [['pulseAi'], []], [['loyalty'], []]] as const) {
    assert.deepEqual(await suggested(card([...addons], starter.moduleKeys)), [...expected], `add-ons: ${addons.join(',') || 'none'}`);
  }
});

test('upgrade mail: free use and Standart get Premium, an admin-pinned module stops it', async () => {
  assert.deepEqual(await suggested({ plan: 'free', subscription: null, modulesOn: [] }), ['premium']);
  assert.deepEqual(await suggested({ plan: 'free', subscription: null, modulesOn: ['menu'] }), ['premium']);
  assert.deepEqual(await suggested({ plan: 'free', subscription: null, modulesOn: ['pulseAi'] }), []);
  assert.deepEqual(await suggested({ plan: 'trial', subscription: null }), [], 'the trial has its own mail');
  const standard = salePlans('tr')[0];
  assert.deepEqual(await suggested(card([], standard.moduleKeys, 'standard')), ['premium']);
});

function card(addonModules: string[], planModules: readonly string[], id = 'starter'): Partial<LifecycleApplyParams['user']> {
  return {
    plan: 'monthly',
    subscription: toMailSubscription({
      status: 'active',
      renewsAt: new Date('2027-04-01T09:00:00Z'),
      source: 'paynkolay',
      addonModules,
      subscriptionPlan: { id, moduleKeys: [...planModules], modulesManaged: true },
    }),
  };
}

/** Plan ids of the suggestion mails one busy business triggers. */
async function suggested(user: Partial<LifecycleApplyParams['user']>): Promise<string[]> {
  const ids: string[] = [];
  const io: Partial<LifecycleIo> = {
    alreadySent: async () => false,
    recordSent: async () => {},
    notifyOps: async () => {},
    sendQrNotDownloaded: async () => true,
    sendFirstFeedbackTips: async () => true,
    sendUpgradeSuggestion: async (p) => {
      ids.push(p.offer!.planId);
      assert.equal(p.pricingUrl, 'https://www.buaze.com/tr/dashboard/modules');
      return true;
    },
  };
  await applyLifecycleRules({
    user: {
      id: 'owner1',
      email: 'owner@example.test',
      name: 'Ayşe',
      plan: 'monthly',
      locale: 'tr',
      createdAt: new Date('2026-12-01T09:00:00Z'),
      businessCount: 1,
      ...user,
    },
    restaurant: { id: 'r1', name: 'Kadıköy', qrGenerationCount: 3, qrFirstDownloadAt: new Date('2026-12-02T09:00:00Z'), feedbackCount: 120 },
    now: new Date('2027-03-10T09:00:00Z'),
    appUrl: 'https://www.buaze.com',
    loadPlans: async () => salePlans('tr'),
    io,
  });
  return ids;
}

test('admin edits of the old module prices have an audit label', () => {
  assert.deepEqual(ACTION_LABELS['admin.module_addons.update'], {
    tr: 'Ek modül fiyatları güncellendi',
    en: 'Add-on module prices updated',
  });
});
