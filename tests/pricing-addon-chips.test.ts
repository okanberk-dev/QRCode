import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PricingPlans, { cardAddons, toggleAddon } from '../src/components/marketing/PricingPlans';
import { MODULE_ADDON_CATALOG, addonOffersForPlan, type ModuleAddonRow } from '../src/lib/module-addons';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import type { PublicPlan } from '../src/lib/subscription-plans';
import { isEntryTierSubscription, type MailPlan } from '../src/lib/email/plan-offer-mail';
import { applyLifecycleRules, toMailSubscription, type LifecycleIo } from '../src/lib/lifecycle-email-rules';
import { ACTION_LABELS } from '../src/lib/audit-log-labels';

/**
 * Add-on module chips on the pricing cards, the upgrade mail for owners who
 * already bought the modules, and the add-on price audit label / revalidation
 * (CLAUDE.md §5.2, §15.2).
 */

(globalThis as { React?: typeof React }).React = React;

const rows = (): ModuleAddonRow[] => MODULE_ADDON_CATALOG.map((r) => ({ ...r }));

function planFrom(key: 'starter' | 'growth' | 'scale', locale: 'tr' | 'en'): PublicPlan {
  const c = PLAN_CATALOG.find((p) => p.key === key)!;
  return {
    id: key,
    name: locale === 'tr' ? c.nameTr : c.nameEn,
    description: '',
    priceMonthly: c.priceUsd,
    priceYearly: Math.round(c.priceYearlyUsd / 12),
    priceYearlyTotal: c.priceYearlyUsd,
    period: 'month',
    features: [],
    buttonText: '',
    buttonHref: '/auth/register',
    isFeatured: c.isFeatured,
    sortOrder: c.sortOrder,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: c.priceUsd },
    paymentProvider: 'paynkolay',
    maxBusinesses: c.maxBusinesses,
    moduleKeys: [...c.moduleKeys],
    tryPrices:
      locale === 'tr'
        ? {
            monthly: c.priceTry,
            listMonthly: c.priceTry,
            yearlyTotal: c.priceYearlyTry,
            yearlyMonthly: Math.round(c.priceYearlyTry / 12),
          }
        : null,
    checkout: { monthlyTry: c.priceTry, yearlyTry: c.priceYearlyTry },
  };
}

const starterOffers = () => {
  const p = planFrom('starter', 'tr');
  return addonOffersForPlan({ moduleKeys: p.moduleKeys, modulesManaged: true, paymentProvider: 'paynkolay' }, rows());
};

test('cardAddons: the add-ons the owner pays for start selected and count in the price', () => {
  const a = cardAddons({ offers: starterOffers(), chosen: undefined, owned: ['loyalty', 'menu'], usd: false });
  // Başlangıç includes the menu: it is not offered, so it is never charged again.
  assert.deepEqual(a.shown.map((o) => o.key), ['pulseAi', 'aiAnalytics', 'surveys', 'loyalty']);
  assert.deepEqual(a.selected, ['loyalty']);
  assert.deepEqual(a.kept, ['loyalty']);
  assert.equal(a.monthlyTry, 299);
  assert.equal(a.monthlyShown, 299);
});

test('cardAddons: a touched card uses the picks, not the owned list', () => {
  const none = cardAddons({ offers: starterOffers(), chosen: [], owned: ['loyalty'], usd: false });
  assert.deepEqual(none.selected, []);
  assert.equal(none.monthlyTry, 0);
  const picks = cardAddons({ offers: starterOffers(), chosen: ['surveys', 'pulseAi', 'nope'], owned: [], usd: false });
  assert.deepEqual(picks.selected, ['pulseAi', 'surveys'], 'catalogue order, unknown keys dropped');
  assert.equal(picks.monthlyTry, 249 + 149);
});

test('cardAddons: the English card totals dollars and keeps an owned module without a dollar price', () => {
  const offers = starterOffers().map((o) => (o.key === 'surveys' ? { ...o, monthlyUsd: null, yearlyUsd: null } : o));
  const visitor = cardAddons({ offers, chosen: ['pulseAi', 'surveys'], owned: [], usd: true });
  assert.ok(!visitor.shown.some((o) => o.key === 'surveys'), 'no dollar price, not offered to a new buyer');
  assert.deepEqual(visitor.selected, ['pulseAi']);
  assert.equal(visitor.monthlyShown, 5);
  assert.equal(visitor.monthlyTry, 249, 'the card payment is still in lira');
  const owner = cardAddons({ offers, chosen: undefined, owned: ['surveys'], usd: true });
  assert.deepEqual(owner.selected, ['surveys']);
  assert.equal(owner.monthlyTry, 149);
  assert.equal(owner.monthlyShown, 0);
});

test('toggleAddon adds and removes in catalogue order', () => {
  assert.deepEqual(toggleAddon([], 'loyalty'), ['loyalty']);
  assert.deepEqual(toggleAddon(['loyalty'], 'pulseAi'), ['pulseAi', 'loyalty']);
  assert.deepEqual(toggleAddon(['pulseAi', 'loyalty'], 'loyalty'), ['pulseAi']);
});

test('pricing cards: chips with the monthly price only for modules a package does not include', () => {
  const plans = (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'tr'));
  const html = renderToStaticMarkup(createElement(PricingPlans, { locale: 'tr', plans, addonRows: rows() }));
  assert.match(html, /Ek modül ekleyin/);
  assert.match(html, /Sadakat kartı · ₺299\/ay/);
  assert.match(html, /Pulse AI yanıt taslakları · ₺249\/ay/);
  // Büyüme and Zincir include every sold module; only Başlangıç lists chips.
  assert.equal(html.match(/Sadakat kartı · /g)?.length, 1);
  assert.match(html, /aria-pressed="false"/);
  // Google review replies are never sold; menu is in every package.
  assert.doesNotMatch(html, /Google yorum yönetimi · /);
  assert.doesNotMatch(html, /Dijital menü · /);
  // Visitors read that the modules are on during the trial and paid after it.
  assert.match(html, /14 günlük denemede bu modüller de açıktır/);
  // Nothing picked yet: the card payment link carries no modules.
  assert.doesNotMatch(html, /modules=/);

  const en = renderToStaticMarkup(
    createElement(PricingPlans, {
      locale: 'en',
      plans: (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'en')),
      addonRows: rows(),
    }),
  );
  assert.match(en, /Loyalty card · \$6\/mo/);
});

test('pricing cards: no chips on a plan without card payment', () => {
  const plans = (['starter', 'growth', 'scale'] as const).map((k) => ({ ...planFrom(k, 'tr'), checkout: null }));
  const html = renderToStaticMarkup(createElement(PricingPlans, { locale: 'tr', plans, addonRows: rows() }));
  assert.doesNotMatch(html, /Ek modül ekleyin/);
});

test('upgrade mail: an owner with Pulse AI or the loyalty card as a paid add-on is not an entry-tier owner', () => {
  const now = new Date('2027-03-10T09:00:00Z');
  const starter = PLAN_CATALOG.find((p) => p.key === 'starter')!;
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

function mailPlans(): MailPlan[] {
  return PLAN_CATALOG.map((p) => ({
    id: p.key,
    name: p.nameTr,
    moduleKeys: p.moduleKeys,
    maxBusinesses: p.maxBusinesses,
    sortOrder: p.sortOrder,
    priceMonthly: p.priceUsd,
    tryPrices: { monthly: p.priceTry, listMonthly: p.priceTry, yearlyTotal: p.priceYearlyTry, yearlyMonthly: Math.round(p.priceYearlyTry / 12) },
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: p.priceUsd },
    features: p.featuresTr,
    isFeatured: p.isFeatured,
  }));
}

test('upgrade mail: not sent to an owner who bought Pulse AI as an add-on', async () => {
  const starter = PLAN_CATALOG.find((p) => p.key === 'starter')!;
  for (const [addons, expected] of [[[], 1], [['pulseAi'], 0], [['loyalty'], 0]] as const) {
    assert.equal(await upgradeMails([...addons], starter.moduleKeys), expected, `add-ons: ${addons.join(',') || 'none'}`);
  }
});

async function upgradeMails(addonModules: string[], planModules: readonly string[]): Promise<number> {
  let upgrades = 0;
  const io: Partial<LifecycleIo> = {
    alreadySent: async () => false,
    recordSent: async () => {},
    notifyOps: async () => {},
    sendQrNotDownloaded: async () => true,
    sendFirstFeedbackTips: async () => true,
    sendUpgradeSuggestion: async () => {
      upgrades += 1;
      return true;
    },
  };
  const results = await applyLifecycleRules({
    user: {
      id: 'owner1',
      email: 'owner@example.test',
      name: 'Ayşe',
      plan: 'monthly',
      locale: 'tr',
      createdAt: new Date('2026-12-01T09:00:00Z'),
      subscription: toMailSubscription({
        status: 'active',
        renewsAt: new Date('2027-04-01T09:00:00Z'),
        source: 'paynkolay',
        addonModules,
        subscriptionPlan: { id: 'starter', moduleKeys: [...planModules], modulesManaged: true },
      }),
      businessCount: 1,
    },
    restaurant: { id: 'r1', name: 'Kadıköy', qrGenerationCount: 3, qrFirstDownloadAt: new Date('2026-12-02T09:00:00Z'), feedbackCount: 120 },
    now: new Date('2027-03-10T09:00:00Z'),
    appUrl: 'https://www.buaze.com',
    loadPlans: async () => mailPlans(),
    io,
  });
  const upgrade = results.find((r) => r.type === 'upgrade_suggestion');
  assert.equal(upgrade?.sent, upgrades > 0);
  return upgrades;
}

test('add-on price changes: audit label and the pages that print add-on prices are refreshed', () => {
  assert.deepEqual(ACTION_LABELS['admin.module_addons.update'], {
    tr: 'Ek modül fiyatları güncellendi',
    en: 'Add-on module prices updated',
  });
  const route = readFileSync('src/app/api/admin/module-addons/route.ts', 'utf8');
  assert.match(route, /revalidateModuleAddonPrices\(\)/);
  const reval = readFileSync('src/lib/marketing-revalidate.ts', 'utf8');
  // Homepage (HomePricing) and every feature page (FeaturePageLayout plan note), both locales.
  for (const call of [
    "revalidatePath('/tr')",
    "revalidatePath('/en')",
    "revalidatePath('/[locale]', 'page')",
    "revalidatePath('/[locale]/features', 'layout')",
    "revalidatePath('/tr/features', 'layout')",
    "revalidatePath('/en/features', 'layout')",
  ]) {
    assert.ok(reval.includes(call), call);
  }
});
