import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PlanComparisonTable from '../src/components/marketing/PlanComparisonTable';
import { keyDifferences } from '../src/components/marketing/home/HomePricing';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import type { PublicPlan } from '../src/lib/subscription-plans';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';

function planFrom(key: 'starter' | 'growth' | 'scale', locale: 'tr' | 'en' = 'tr'): PublicPlan {
  const c = PLAN_CATALOG.find((p) => p.key === key)!;
  return {
    id: key,
    name: locale === 'tr' ? c.nameTr : c.nameEn,
    description: '',
    priceMonthly: c.priceUsd,
    priceYearly: Math.round(c.priceYearlyUsd / 12),
    priceYearlyTotal: c.priceYearlyUsd,
    period: 'month',
    features: locale === 'tr' ? c.featuresTr : c.featuresEn,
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
        ? { monthly: c.priceTry, listMonthly: c.priceTry, yearlyTotal: c.priceYearlyTry, yearlyMonthly: Math.round(c.priceYearlyTry / 12) }
        : null,
    checkout: null,
    contactSales: c.contactSales,
    extraBusiness:
      c.maxExtraBusinesses != null
        ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
        : null,
  };
}

// tsx compiles the components' JSX with the classic runtime (tsconfig keeps JSX for Next).
(globalThis as { React?: typeof React }).React = React;

const PLANS = [planFrom('starter'), planFrom('growth'), planFrom('scale')];

function rowCells(html: string, label: string): string[] {
  const start = html.indexOf(label);
  assert.ok(start > -1, `row "${label}" missing`);
  const row = html.slice(start, html.indexOf('</tr>', start));
  return [...row.matchAll(/<span class="sr-only">([^<]+)<\/span>/g)].map((m) => m[1]);
}

test('comparison table: per-business prices, business capacity and the Franchise meeting', () => {
  const html = renderToStaticMarkup(createElement(PlanComparisonTable, { locale: 'tr', plans: PLANS }));
  assert.match(html, /<caption class="sr-only">/);
  assert.match(html, />İşletme başına ₺499\/ay</);
  assert.match(html, />İşletme başına ₺999\/ay</);
  assert.match(html, /Size özel fiyat<a [^>]*href="\/tr\/contact\?konu=franchise">Görüşme planlayın</);
  assert.doesNotMatch(html, /₺0/);
  assert.equal((html.match(/>10 işletmeye kadar</g) ?? []).length, 2);
  assert.match(html, />Sınırsız</);
  // Per-business plans need no separate extra-business row.
  assert.doesNotMatch(html, /Ek işletme/);
  assert.match(html, /Franchise paketinin fiyatı görüşmede/);
});

test('comparison table: module rows follow moduleKeys', () => {
  const html = renderToStaticMarkup(createElement(PlanComparisonTable, { locale: 'tr', plans: PLANS }));
  assert.deepEqual(rowCells(html, 'Dijital QR menü'), ['Var', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Pulse AI yanıt taslakları'), ['Yok', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Dijital sadakat kartı'), ['Yok', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)'), [
    'Yok',
    'Yok',
    'Var',
  ]);
  assert.deepEqual(rowCells(html, 'Müşteri listesi'), ['Var', 'Var', 'Var']);
  // The other review platforms are a module row of their own (Genel model, §15.2).
  assert.deepEqual(rowCells(html, 'Google dışındaki 9 yorum platformu (Yemeksepeti, Booking.com…)'), ['Var', 'Var', 'Var']);
});

test('comparison table: free column and extra-business row (an extra priced unlike the plan)', () => {
  const withExtras = PLANS.map((p) =>
    p.id === 'growth' ? { ...p, maxBusinesses: 3, extraBusiness: { max: 6, tryMonthly: 249, usdMonthly: 5 } } : p,
  );
  const html = renderToStaticMarkup(
    createElement(PlanComparisonTable, { locale: 'tr', plans: withExtras, showFree: true }),
  );
  assert.match(html, />Ücretsiz</);
  // Free column: Google only, the other platforms are off.
  assert.deepEqual(rowCells(html, 'Google dışındaki 9 yorum platformu (Yemeksepeti, Booking.com…)'), ['Yok', 'Var', 'Var', 'Var']);
  assert.match(html, /En çok \+6, her biri ₺249\/ay/);
  // Free first, then the paid plans: the free plan has no modules.
  assert.deepEqual(rowCells(html, 'Pulse AI yanıt taslakları'), ['Yok', 'Yok', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Müşteri listesi'), ['Var', 'Var', 'Var', 'Var']);
});

test('comparison table: a module sold as an add-on shows its price instead of a dash', () => {
  const rows = MODULE_ADDON_CATALOG.map((r) => ({ ...r }));
  const html = renderToStaticMarkup(
    createElement(PlanComparisonTable, { locale: 'tr', plans: PLANS, showFree: true, addonRows: rows }),
  );
  const row = (label: string) => {
    const start = html.indexOf(label);
    return html.slice(start, html.indexOf('</tr>', start));
  };
  // Başlangıç lacks loyalty: priced add-on; the free plan cannot buy add-ons.
  const loyalty = row('Dijital sadakat kartı');
  assert.match(loyalty, /Eklenebilir, ₺299\/ay/);
  assert.deepEqual(rowCells(html, 'Dijital sadakat kartı'), ['Yok', 'Var', 'Var']);
  // Google review replies are not sold on their own: still a dash.
  assert.doesNotMatch(row('Google yorumlarına panelden yanıt'), /Eklenebilir/);
  // English page: USD price.
  const en = renderToStaticMarkup(
    createElement(PlanComparisonTable, {
      locale: 'en',
      plans: (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'en')),
      addonRows: rows,
    }),
  );
  assert.match(en, /Add-on, \$6\/mo/);
});

test('comparison table: hidden when a plan does not manage modules', () => {
  const unmanaged = [...PLANS.slice(0, 2), { ...PLANS[2], moduleKeys: [] }];
  assert.equal(renderToStaticMarkup(createElement(PlanComparisonTable, { locale: 'tr', plans: unmanaged })), '');
  assert.equal(renderToStaticMarkup(createElement(PlanComparisonTable, { locale: 'tr', plans: [] })), '');
});

test('homepage teaser: at most three differences per plan, derived from modules', () => {
  const [starter, growth, scale] = PLANS;
  const s = keyDifferences(starter, null, 'tr');
  assert.equal(s.length, 3);
  assert.ok(s.includes('Dijital QR menü'));
  const g = keyDifferences(growth, starter, 'tr');
  assert.equal(g[0], 'Başlangıç paketindeki her şey');
  assert.ok(g.includes('Pulse AI yanıt taslakları'));
  assert.ok(g.length <= 3);
  const z = keyDifferences(scale, growth, 'tr');
  assert.deepEqual(z, ['Büyüme paketindeki her şey', 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)']);
  const en = keyDifferences(planFrom('growth', 'en'), planFrom('starter', 'en'), 'en');
  assert.equal(en[0], 'Everything in Starter');
});

test('homepage teaser: plans without modules fall back to their bullets', () => {
  const plan = { ...PLANS[1], moduleKeys: [] };
  assert.deepEqual(keyDifferences(plan, null, 'tr'), plan.features.slice(0, 3));
});
