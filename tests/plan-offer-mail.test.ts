import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isEntryTierSubscription,
  orderPlansForMail,
  pickUpgradeOffer,
  planHighlights,
  planPeriodLabel,
  type MailPlan,
} from '../src/lib/email/plan-offer-mail';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { setMailCopyDraft } from '../src/lib/email/copy-loader';
import { renderTrialEnding } from '../src/lib/email/templates/trial-ending';
import { STAFF_HOURS_LAPSE } from '../src/lib/free-tier';
import { renderUpgradeSuggestion } from '../src/lib/email/templates/upgrade-suggestion';
import { planChangePeriodStart } from '../src/lib/billing/paynkolay-billing';

// Conversion mails name the real plans: trial-ending shows the plan list, the
// upgrade suggestion goes to entry-tier payers only, and paying during the
// trial keeps the remaining trial days.

function plans(locale: 'tr' | 'en'): MailPlan[] {
  return PLAN_CATALOG.map((p) => ({
    id: p.key,
    name: locale === 'tr' ? p.nameTr : p.nameEn,
    moduleKeys: p.moduleKeys,
    maxBusinesses: p.maxBusinesses,
    sortOrder: p.sortOrder,
    priceMonthly: p.priceUsd,
    tryPrices:
      locale === 'tr'
        ? { monthly: p.priceTry, listMonthly: p.priceTry, yearlyTotal: p.priceYearlyTry, yearlyMonthly: Math.round(p.priceYearlyTry / 12) }
        : null,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: p.priceUsd },
    features: locale === 'tr' ? p.featuresTr : p.featuresEn,
    isFeatured: p.isFeatured,
    contactSales: p.contactSales,
    extraBusiness:
      p.maxExtraBusinesses != null
        ? { max: p.maxExtraBusinesses, tryMonthly: p.extraBusinessPriceTry, usdMonthly: p.extraBusinessPriceUsd }
        : null,
  }));
}

const NOW = new Date('2027-03-10T09:00:00Z');
const starterModules = PLAN_CATALOG.find((p) => p.key === 'starter')!.moduleKeys;
const growthModules = PLAN_CATALOG.find((p) => p.key === 'growth')!.moduleKeys;

describe('plan data for conversion mails', () => {
  it('splits the "everything in" line off a higher tier and keeps the rest as bullets', () => {
    const growth = PLAN_CATALOG.find((p) => p.key === 'growth')!;
    const tr = planHighlights(growth.featuresTr, 3);
    assert.equal(tr.base, 'Başlangıç paketindeki her şey');
    assert.deepEqual(tr.items, growth.featuresTr.slice(1, 4));
    const en = planHighlights(growth.featuresEn, 2);
    assert.equal(en.base, 'Everything in Starter');
    assert.equal(en.items.length, 2);
    const starter = planHighlights(PLAN_CATALOG[0].featuresTr, 3);
    assert.equal(starter.base, null);
    assert.equal(starter.items.length, 3);
  });

  it('prints "per business" or the business count under the price', () => {
    assert.equal(planPeriodLabel(1, 'tr', true), '/ ay · işletme başına');
    assert.equal(planPeriodLabel(1, 'en', true), '/ mo · per business');
    assert.equal(planPeriodLabel(3, 'tr'), '/ ay · 3 işletme dahil');
    assert.equal(planPeriodLabel(1, 'tr'), '/ ay · 1 işletme');
    assert.equal(planPeriodLabel(10, 'en'), '/ mo · 10 businesses included');
    assert.equal(planPeriodLabel(null, 'en'), '/ mo');
  });

  it('orders the featured plan first, then the cheaper tiers, and drops free and contact-sales plans', () => {
    const list = [...plans('tr'), { ...plans('tr')[0], id: 'free', name: 'Ücretsiz', tryPrices: null, priceMonthly: 0, discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 } }];
    assert.deepEqual(orderPlansForMail(list).map((p) => p.id), ['growth', 'starter']);
  });

  it('recognises the entry tier by modules, not by name', () => {
    const sub = (moduleKeys: readonly string[], over: Record<string, unknown> = {}) => ({
      status: 'active',
      renewsAt: new Date('2027-04-10T09:00:00Z'),
      plan: { id: 'p', moduleKeys, modulesManaged: true },
      ...over,
    });
    assert.equal(isEntryTierSubscription(sub(starterModules), NOW), true);
    assert.equal(isEntryTierSubscription(sub(growthModules), NOW), false);
    assert.equal(isEntryTierSubscription(sub([]), NOW), true, 'core only');
    assert.equal(isEntryTierSubscription(sub(starterModules, { status: 'canceled' }), NOW), false);
    assert.equal(isEntryTierSubscription(sub(starterModules, { renewsAt: new Date('2027-03-01T00:00:00Z') }), NOW), false);
    assert.equal(isEntryTierSubscription(sub(starterModules, { plan: { id: 'p', moduleKeys: [], modulesManaged: false } }), NOW), false, 'legacy plan with manual switches');
    assert.equal(isEntryTierSubscription(sub(starterModules, { plan: null }), NOW), false);
    assert.equal(isEntryTierSubscription(null, NOW), false);
  });

  it('suggests the cheapest plan with Pulse AI that covers the businesses, with its own bullets and price', () => {
    const offer = pickUpgradeOffer(plans('tr'), 'starter', 1, 'tr');
    assert.ok(offer);
    assert.equal(offer.planId, 'growth');
    assert.equal(offer.name, 'Büyüme');
    assert.equal(offer.price, '₺999');
    assert.equal(offer.maxBusinesses, 1);
    assert.equal(offer.perBusiness, true);
    assert.ok(offer.gains.includes('Pulse AI yanıt taslakları'));
    assert.ok(offer.gains.some((g) => g.startsWith('Dijital sadakat kartı')));
    assert.ok(offer.gains.includes('Müşteri anketleri'));
    assert.ok(!offer.gains.some((g) => /her şey/.test(g)));
    assert.equal(pickUpgradeOffer(plans('tr'), 'starter', 5, 'tr')?.planId, 'growth', 'per business: Growth covers 5');
    assert.equal(pickUpgradeOffer(plans('tr'), 'starter', 11, 'tr'), null, 'never the contact-sales Franchise');
    assert.equal(pickUpgradeOffer(plans('en'), 'starter', 1, 'en')?.price, '$20');
    assert.equal(pickUpgradeOffer(plans('tr').filter((p) => p.id === 'starter'), 'starter', 1, 'tr'), null);
  });

  it('starts the paid period at the trial end while the trial end is ahead, paid or not', () => {
    const end = new Date('2027-03-15T09:00:00Z');
    const DAY = 24 * 3600_000;
    assert.equal(planChangePeriodStart(end, 0, NOW)?.toISOString(), end.toISOString());
    assert.equal(planChangePeriodStart(end, 3, NOW)?.toISOString(), new Date(end.getTime() + 3 * DAY).toISOString(), 'days after the trial end');
    assert.equal(planChangePeriodStart(new Date('2027-03-01T00:00:00Z'), 0, NOW), null, 'trial over');
    assert.equal(planChangePeriodStart(new Date('2027-03-01T00:00:00Z'), 2, NOW)?.toISOString(), new Date(NOW.getTime() + 2 * DAY).toISOString());
    assert.equal(planChangePeriodStart(null, 0, NOW), null);
  });
});

describe('conversion mail rendering', () => {
  before(() => {
    for (const locale of ['tr', 'en'] as const) {
      setMailCopyDraft('trial-ending', locale, {});
      setMailCopyDraft('upgrade-suggestion', locale, {});
    }
  });

  it('trial-ending lists the real plans and no invented offers', async () => {
    const { subject, html, text } = await renderTrialEnding(
      {
        firstName: 'Mert',
        daysLeft: 3,
        usage: { reviews: 41, avgRating: 4.6, aiReplies: 9, growthPct: 100 },
        upgradeUrl: 'https://www.buaze.com/tr/dashboard/account?section=billing',
        plans: plans('tr'),
      },
      'tr',
    );
    assert.equal(subject, 'Deneme süreniz 3 gün sonra bitiyor');
    for (const name of ['Büyüme', 'Başlangıç']) assert.ok(html.includes(name), name);
    assert.ok(!html.includes('Franchise'), 'the contact-sales plan has no price to list');
    assert.ok(html.indexOf('Büyüme') < html.indexOf('Başlangıç'), 'featured plan first');
    assert.match(html, /₺999/);
    assert.doesNotMatch(html, /₺0\b/);
    assert.match(html, /işletme başına/);
    assert.match(html, /Pulse AI yanıt taslakları/);
    assert.match(html, /otomatik çekim yoktur/);
    assert.match(html, /kalan deneme günleriniz kaybolmaz/);
    assert.doesNotMatch(html, /Pulse (Starter|Pro)|%50|webhook|OAuth|organik/i);
    assert.doesNotMatch(html, /\+100%/, 'no growth stat for a trial');
    assert.match(text, /Büyüme \(Önerilen\): ₺999 \/ ay · işletme başına/);
    assert.ok(!/\$\{/.test(html + text), 'no leaked placeholder');
  });

  it('trial-ending still renders without a plan list', async () => {
    const { html, text } = await renderTrialEnding(
      { daysLeft: 1, usage: { reviews: null, avgRating: null, aiReplies: null }, upgradeUrl: 'https://x.test/a' },
      'en',
    );
    assert.match(html, /Pick modules/);
    assert.doesNotMatch(html, /Recommended/);
    assert.match(text, /no automatic charge/);
  });

  it('trial-ending under the Genel model lists module prices, not plans', async () => {
    const genel = {
      ...plans('tr')[0],
      id: 'genel',
      name: 'Genel',
      moduleKeys: [],
      modulesManaged: true,
      freeBase: true,
      isFeatured: true,
      tryPrices: { monthly: 0, listMonthly: 0, yearlyTotal: 0, yearlyMonthly: 0 },
      priceMonthly: 0,
      features: ['Tek işletme'],
    };
    const params = {
      firstName: 'Mert',
      daysLeft: 3,
      usage: { reviews: null, avgRating: null, aiReplies: null },
      upgradeUrl: 'https://www.buaze.com/tr/dashboard/modules',
      plans: [genel],
      modules: [
        { name: 'Pulse AI yanıt taslakları', price: '₺249' },
        { name: 'Sadakat kartı', price: '₺299' },
      ],
    };
    const { html, text } = await renderTrialEnding({ ...params, closingModules: ['pulseAi', 'loyalty', 'attendance'] }, 'tr');
    assert.match(html, /Modül fiyatları \(aylık\)/);
    assert.match(html, /Sadakat kartı/);
    assert.match(html, /₺299/);
    assert.doesNotMatch(html, /Önerilen/, 'no plan card');
    assert.match(text, /Pulse AI yanıt taslakları: ₺249/);
    assert.match(html, /ücretsiz Genel pakette/);
    // Staff hours have no price of their own: under the list, and only when they turn off.
    assert.ok(html.indexOf(STAFF_HOURS_LAPSE.tr) > html.indexOf('₺299'));
    assert.ok(text.includes(STAFF_HOURS_LAPSE.tr));
    const kept = await renderTrialEnding({ ...params, closingModules: ['pulseAi', 'loyalty'] }, 'tr');
    assert.ok(!(kept.html + kept.text).includes(STAFF_HOURS_LAPSE.tr));
  });

  it('upgrade suggestion under the Genel model offers one module with its price', async () => {
    const genel = { ...plans('tr')[0], id: 'genel', name: 'Genel', moduleKeys: [], modulesManaged: true, freeBase: true, paymentProvider: 'paynkolay' as const };
    const prices = [
      { key: 'pulseAi', monthlyTry: 249, monthlyUsd: 5 },
      { key: 'loyalty', monthlyTry: 299, monthlyUsd: 6 },
    ];
    const offer = pickUpgradeOffer([genel], null, 1, 'tr', prices, [])!;
    assert.equal(offer.kind, 'module');
    assert.equal(offer.moduleKey, 'pulseAi');
    assert.match(offer.price, /249/);
    // Pulse AI already bought: the loyalty card is next.
    assert.equal(pickUpgradeOffer([genel], null, 1, 'tr', prices, ['pulseAi'])?.moduleKey, 'loyalty');
    assert.equal(pickUpgradeOffer([genel], null, 1, 'tr', prices, ['pulseAi', 'loyalty']), null);
    const { subject } = await renderUpgradeSuggestion(
      { firstName: 'Mert', restaurantName: 'Kahve Dükkanı', feedbackCount: 60, pricingUrl: 'https://x.test/m', offer },
      'tr',
    );
    assert.equal(subject, `Kahve Dükkanı için ${offer.name}`);
  });

  it('upgrade-suggestion names the plan, its price and what it adds', async () => {
    const offer = pickUpgradeOffer(plans('tr'), 'starter', 1, 'tr');
    const { subject, html, text } = await renderUpgradeSuggestion(
      { firstName: 'Mert', restaurantName: 'Kahve Dükkanı', feedbackCount: 1204, pricingUrl: 'https://x.test/p', offer },
      'tr',
    );
    assert.equal(subject, 'Büyüme paketi Kahve Dükkanı için neler açar');
    assert.match(html, /₺999/);
    assert.doesNotMatch(html, /Buaze Pro/);
    assert.match(html, /işletme başına/);
    assert.match(html, /Müşteri anketleri/);
    assert.match(text, /Büyüme: ₺999 \/ ay · işletme başına/);
    assert.match(text, /1\.204/);
  });
});
