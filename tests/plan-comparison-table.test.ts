import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PlanComparisonTable from '../src/components/marketing/PlanComparisonTable';
import { keyDifferences } from '../src/components/marketing/home/HomePricing';
import { PLAN_CATALOG } from '../src/lib/plan-catalog';
import type { PublicPlan } from '../src/lib/subscription-plans';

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

test('comparison table: business counts come from maxBusinesses', () => {
  const html = renderToStaticMarkup(createElement(PlanComparisonTable, { locale: 'tr', plans: PLANS }));
  assert.match(html, /<caption class="sr-only">/);
  assert.match(html, />1 işletme</);
  assert.match(html, />3 işletmeye kadar</);
  assert.match(html, />10 işletmeye kadar</);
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
  // externalPlatforms has no row of its own; it drives the platform row.
  assert.doesNotMatch(html, /Google dışı platformlar/);
});

test('comparison table: free column and extra-business row', () => {
  const withExtras = PLANS.map((p) =>
    p.id === 'growth' ? { ...p, extraBusiness: { max: 6, tryMonthly: 249, usdMonthly: 5 } } : p,
  );
  const html = renderToStaticMarkup(
    createElement(PlanComparisonTable, { locale: 'tr', plans: withExtras, showFree: true }),
  );
  assert.match(html, />Ücretsiz</);
  assert.match(html, />Yalnız Google</);
  assert.match(html, /En çok \+6 · ₺249\/ay/);
  // Free first, then the paid plans: the free plan has no modules.
  assert.deepEqual(rowCells(html, 'Pulse AI yanıt taslakları'), ['Yok', 'Yok', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Müşteri listesi'), ['Var', 'Var', 'Var', 'Var']);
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
