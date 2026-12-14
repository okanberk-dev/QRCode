import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addonPriceOn,
  cheapestAddonRoute,
  formatAddonPrice,
  formatMoney,
  type AddonPlan,
} from '../src/lib/plan-offer';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';

/** Add-on module helpers (CLAUDE.md §5.2, §15.2). */

const PLANS: AddonPlan[] = PLAN_CATALOG.map((c) => ({
  id: c.key,
  name: c.nameTr,
  moduleKeys: [...c.moduleKeys],
  maxBusinesses: c.maxBusinesses,
  sortOrder: c.sortOrder,
  priceMonthly: c.priceUsd,
  tryPrices: {
    monthly: c.priceTry,
    listMonthly: c.priceTry,
    yearlyTotal: c.priceYearlyTry,
    yearlyMonthly: Math.round(c.priceYearlyTry / 12),
  },
  discount: { active: false, type: null, value: null, label: '', discountedMonthly: 0 },
  paymentProvider: 'paynkolay',
}));

const PRICES = [
  { key: 'pulseAi', monthlyTry: 249, monthlyUsd: 5 },
  { key: 'loyalty', monthlyTry: 299, monthlyUsd: 6 },
  { key: 'menu', monthlyTry: 149, monthlyUsd: 3 },
];

test('formatMoney and formatAddonPrice follow the page currency', () => {
  assert.match(formatMoney(249, 'TRY', 'tr'), /249/);
  assert.equal(formatMoney(5, 'USD', 'en'), '$5');
  assert.match(formatAddonPrice({ monthlyTry: 249, monthlyUsd: 5 }, 'tr'), /₺\s?249/);
  assert.equal(formatAddonPrice({ monthlyTry: 249, monthlyUsd: 5 }, 'en'), '$5');
  // No USD price: the English page shows the lira price instead of nothing.
  assert.match(formatAddonPrice({ monthlyTry: 249, monthlyUsd: null }, 'en'), /249/);
});

test('addonPriceOn: only a card-paid plan that manages modules and lacks the module', () => {
  const starter = PLANS.find((p) => p.id === 'starter')!;
  assert.equal(addonPriceOn(starter, 'loyalty', PRICES)?.monthlyTry, 299);
  // Included in the package: nothing to buy.
  assert.equal(addonPriceOn(starter, 'menu', PRICES), null);
  // Not sold.
  assert.equal(addonPriceOn(starter, 'surveys', PRICES), null);
  assert.equal(addonPriceOn(starter, 'loyalty', [{ key: 'loyalty', monthlyTry: 0, monthlyUsd: null }]), null);
  // Manual plans and plans that do not manage modules cannot sell add-ons.
  assert.equal(addonPriceOn({ ...starter, paymentProvider: 'manual' }, 'loyalty', PRICES), null);
  assert.equal(addonPriceOn({ ...starter, moduleKeys: [] }, 'loyalty', PRICES), null);
});

test('cheapestAddonRoute names the cheapest plan that can add the module', () => {
  const route = cheapestAddonRoute(PLANS, 'loyalty', PRICES);
  assert.equal(route?.plan.id, 'starter');
  assert.equal(route?.addon.monthlyTry, 299);
  // Every plan includes the menu: no add-on route.
  assert.equal(cheapestAddonRoute(PLANS, 'menu', PRICES), null);
  // The plan must still cover the businesses (Başlangıç has no extras here).
  assert.equal(cheapestAddonRoute(PLANS, 'loyalty', PRICES, 2), null);
});
