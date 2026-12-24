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
import { salePlans } from './fixtures/sale-plans';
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

  it('says how many businesses the price covers', () => {
    assert.equal(planPeriodLabel(1, 'tr'), '/ ay, 1 işletme için');
    assert.equal(planPeriodLabel(3, 'tr'), '/ ay, 3 işletme için');
    assert.equal(planPeriodLabel(1, 'en'), '/ mo, for 1 business');
    assert.equal(planPeriodLabel(10, 'en'), '/ mo, for 10 businesses');
  });

  it('orders the featured plan first, then the cheaper tiers, and drops free and contact-sales plans', () => {
    const list = [...plans('tr'), { ...plans('tr')[0], id: 'free', name: 'Ücretsiz', tryPrices: null, priceMonthly: 0, discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 } }];
    assert.deepEqual(orderPlansForMail(list).map((p) => p.id), ['growth', 'starter']);
    assert.deepEqual(orderPlansForMail(list, 11), [], 'no price for more businesses than a card plan covers');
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
    assert.equal(offer.businesses, 1);
    assert.ok(offer.gains.includes('Pulse AI yanıt taslakları'));
    assert.ok(offer.gains.some((g) => g.startsWith('Dijital sadakat kartı')));
    assert.ok(offer.gains.includes('Müşteri anketleri'));
    assert.ok(!offer.gains.some((g) => /her şey/.test(g)));
    assert.equal(pickUpgradeOffer(plans('tr'), 'starter', 5, 'tr')?.planId, 'growth', 'per business: Growth covers 5');
    assert.equal(pickUpgradeOffer(plans('tr'), 'starter', 11, 'tr'), null, 'never the contact-sales Franchise');
    assert.equal(pickUpgradeOffer(plans('en'), 'starter', 1, 'en')?.price, '$20');
    assert.equal(pickUpgradeOffer(plans('tr').filter((p) => p.id === 'starter'), 'starter', 1, 'tr'), null);
  });

  it('plans on sale: Premium, for an owner on free use, on Standart or on Genel', () => {
    for (const current of [null, 'standard', 'genel']) {
      const offer = pickUpgradeOffer(salePlans('tr'), current, 1, 'tr');
      assert.equal(offer?.planId, 'premium');
      assert.equal(offer?.price, '₺900');
    }
    const three = pickUpgradeOffer(salePlans('tr'), null, 3, 'tr');
    assert.equal(three?.price, '₺1.900', 'the plan and two more businesses');
    assert.equal(three?.businesses, 3);
    assert.equal(pickUpgradeOffer(salePlans('tr'), 'premium', 1, 'tr'), null);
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
    assert.match(html, /1 işletme için/);
    assert.match(html, /Pulse AI yanıt taslakları/);
    assert.match(html, /otomatik çekim yoktur/);
    assert.match(html, /kalan deneme günleriniz kaybolmaz/);
    assert.doesNotMatch(html, /Pulse (Starter|Pro)|%50|webhook|OAuth|organik/i);
    assert.doesNotMatch(html, /\+100%/, 'no growth stat for a trial');
    assert.match(text, /Büyüme: ₺999 \/ ay, 1 işletme için/);
    assert.ok(!/\$\{/.test(html + text), 'no leaked placeholder');
  });

  it('trial-ending still renders without a plan list', async () => {
    const { html, text } = await renderTrialEnding(
      { daysLeft: 1, usage: { reviews: null, avgRating: null, aiReplies: null }, upgradeUrl: 'https://x.test/a' },
      'en',
    );
    assert.match(html, /Choose your plan/);
    assert.doesNotMatch(html, /Everything from your trial/);
    assert.match(text, /no automatic charge/);
  });

  it('trial-ending: Premium first, then Standart, and what happens without a payment', async () => {
    const params = {
      firstName: 'Mert',
      daysLeft: 3,
      usage: { reviews: null, avgRating: null, aiReplies: null },
      upgradeUrl: 'https://www.buaze.com/tr/dashboard/modules',
      plans: salePlans('tr'),
      businessCount: 2,
      lapseModules: { closing: ['menu', 'attendance'], kept: ['externalPlatforms'] },
    };
    const { html, text } = await renderTrialEnding(params, 'tr');
    assert.match(text, /Premium: ₺1\.400 \/ ay, 2 işletme için\nDenemedeki her şey açık kalır[\s\S]*Standart: ₺1\.100 \/ ay, 2 işletme için/);
    assert.match(html, /Standart paketindeki her şey/);
    assert.equal(html.match(/Denemedeki her şey açık kalır/g)?.length, 1, 'only on Premium');
    // A module no plan on the list has: the promise would be false.
    const google = await renderTrialEnding({ ...params, lapseModules: { closing: ['menu', 'googleReviews'] } }, 'tr');
    assert.doesNotMatch(google.html, /Denemedeki her şey açık kalır/);
    const lapse = 'tüm işletmeleriniz ücretsiz kullanımda açık kalır. Menü ve mesai takibi siz paket seçene kadar kapanır.';
    assert.ok(text.includes(lapse));
    assert.ok(html.includes(lapse));
    assert.doesNotMatch(html + text, /Genel paket|modül|→/i);
    const en = await renderTrialEnding({ ...params, plans: salePlans('en') }, 'en');
    assert.match(en.text, /Premium: \$28 \/ mo, for 2 businesses\nEverything from your trial stays on/);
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
    assert.match(html, /1 işletme için/);
    assert.match(html, /Müşteri anketleri/);
    assert.match(text, /Büyüme: ₺999 \/ ay, 1 işletme için/);
    assert.match(text, /1\.204/);
  });
});
