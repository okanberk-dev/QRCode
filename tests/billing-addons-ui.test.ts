import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  carriedAddons,
  carriedAddonsTry,
  readSummaryAddons,
} from '../src/components/dashboard/billing/billing-addons';
import ModuleAddonsTable from '../src/components/marketing/ModuleAddonsTable';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import type { PublicPlan } from '../src/lib/subscription-plans';

/** Add-on modules in the owner billing card and on /pricing (CLAUDE.md §5.2, §15.2). */

(globalThis as { React?: typeof React }).React = React;

test('readSummaryAddons keeps known keys, safe links and drops offers for active modules', () => {
  const addons = readSummaryAddons({
    active: ['loyalty', 'nope'],
    offers: [
      { key: 'pulseAi', monthlyTry: 249, yearlyTry: 2490, href: '/api/billing/paynkolay/checkout?planId=p&modules=pulseAi' },
      { key: 'loyalty', monthlyTry: 299, yearlyTry: 2990, href: '/x' },
      { key: 'surveys', monthlyTry: 149, href: 'https://evil.example/' },
      { key: 'menu', monthlyTry: 0, href: '/y' },
    ],
    removeHrefs: { loyalty: '/api/billing/paynkolay/checkout?planId=p', pulseAi: '/z', menu: 'javascript:alert(1)' },
  });
  assert.deepEqual(addons.active, ['loyalty']);
  assert.deepEqual(
    addons.offers.map((o) => o.key),
    ['pulseAi'],
  );
  assert.deepEqual(Object.keys(addons.removeHrefs), ['loyalty']);
  // Offers price the picker too; the active add-on is priced from its offer row.
  assert.deepEqual(addons.prices.pulseAi, { monthlyTry: 249, yearlyTry: 2490 });
  assert.deepEqual(addons.prices.loyalty, { monthlyTry: 299, yearlyTry: 2990 });
});

test('readSummaryAddons: an older server without the block means no add-ons', () => {
  for (const value of [undefined, null, 'x', { active: 'loyalty' }]) {
    const a = readSummaryAddons(value);
    assert.deepEqual(a.active, []);
    assert.deepEqual(a.offers, []);
  }
});

test('carriedAddons: a picker plan keeps the add-ons it does not include', () => {
  const card = { moduleKeys: ['menu', 'externalPlatforms'], paymentProvider: 'paynkolay' };
  assert.deepEqual(carriedAddons(card, ['loyalty', 'menu']), ['loyalty']);
  assert.deepEqual(carriedAddons({ ...card, moduleKeys: ['loyalty', 'menu'] }, ['loyalty']), []);
  // Manual plans and plans that do not manage modules carry none.
  assert.deepEqual(carriedAddons({ ...card, paymentProvider: 'manual' }, ['loyalty']), []);
  assert.deepEqual(carriedAddons({ ...card, moduleKeys: [] }, ['loyalty']), []);
});

test('carriedAddonsTry: sum for the cycle, null when a price is unknown', () => {
  const prices = { loyalty: { monthlyTry: 299, yearlyTry: 2990 }, pulseAi: { monthlyTry: 249, yearlyTry: 2490 } };
  assert.equal(carriedAddonsTry([], prices, 'monthly'), 0);
  assert.equal(carriedAddonsTry(['loyalty', 'pulseAi'], prices, 'monthly'), 548);
  assert.equal(carriedAddonsTry(['loyalty'], prices, 'yearly'), 2990);
  assert.equal(carriedAddonsTry(['surveys'], prices, 'monthly'), null);
});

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
    tryPrices: null,
    checkout: null,
  };
}

test('pricing add-on table: sold modules only, priced in the page currency, with the plans that include them', () => {
  const plans = (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'tr'));
  const html = renderToStaticMarkup(
    createElement(ModuleAddonsTable, { locale: 'tr', plans, rows: MODULE_ADDON_CATALOG.map((r) => ({ ...r })) }),
  );
  assert.match(html, /Modül fiyatları/);
  assert.match(html, /₺299/);
  assert.match(html, /Büyüme ve Franchise paketlerinde dahil/);
  // In every package: nothing to buy, not listed. Google replies are not sold.
  assert.doesNotMatch(html, /Dijital QR menü/);
  assert.doesNotMatch(html, /Google yorumlarına yanıt/);
  const en = renderToStaticMarkup(
    createElement(ModuleAddonsTable, {
      locale: 'en',
      plans: (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'en')),
      rows: MODULE_ADDON_CATALOG.map((r) => ({ ...r })),
    }),
  );
  assert.match(en, /\$6/);
});

test('pricing add-on table: hidden when nothing is sold or plans do not manage modules', () => {
  const plans = (['starter', 'growth', 'scale'] as const).map((k) => planFrom(k, 'tr'));
  const off = MODULE_ADDON_CATALOG.map((r) => ({ ...r, isActive: false }));
  assert.equal(renderToStaticMarkup(createElement(ModuleAddonsTable, { locale: 'tr', plans, rows: off })), '');
  const unmanaged = plans.map((p) => ({ ...p, moduleKeys: [] }));
  assert.equal(
    renderToStaticMarkup(
      createElement(ModuleAddonsTable, { locale: 'tr', plans: unmanaged, rows: MODULE_ADDON_CATALOG.map((r) => ({ ...r })) }),
    ),
    '',
  );
});
