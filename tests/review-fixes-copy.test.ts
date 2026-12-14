import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAN_CATALOG, SELF_SERVE_MAX_BUSINESSES, businessLimitsSentence } from '../src/lib/plan-catalog';
import { LEGACY_PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { cheapestPlanFor, plansFor, formatPlanPrice, type OfferPlan } from '../src/lib/plan-offer';
import { BILLING_COPY } from '../src/lib/billing/billing-copy';

// Copy fixes from the package review (CLAUDE.md §15.2): business limits with
// extra businesses, the "from" price of the multi-location plan note, branch
// tools that every plan has, and the plan picker note about the menu.

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/* ─── Finding 2: business limits include extra businesses ─── */

test('business limits sentence: one business free, extra businesses up to the self-serve cap, Franchise above', () => {
  const tr = businessLimitsSentence('tr');
  const en = businessLimitsSentence('en');
  assert.match(tr, /bir işletme ücretsizdir/);
  assert.match(tr, new RegExp(`${SELF_SERVE_MAX_BUSINESSES} işletmeye kadar`));
  assert.match(tr, /Franchise/);
  assert.match(en, /One business is free/);
  assert.match(en, /Franchise/);
  assert.match(businessLimitsSentence('tr', '₺499'), /her ek işletme aylık ₺499 ile eklenir/);
});

test('multi-location page reads its limits from the catalog', () => {
  const src = read('src/app/[locale]/features/multi-location/page.tsx');
  assert.match(src, /businessLimitsSentence\('tr'\)/);
  assert.match(src, /businessLimitsSentence\('en'\)/);
  assert.match(src, /String\(SELF_SERVE_MAX_BUSINESSES\)/);
  for (const stale of ['3 / 9 / 30', '+2 / +6 / +20', 'Zincir']) {
    assert.ok(!src.includes(stale), `stale limit wording: ${stale}`);
  }
});

/* ─── Finding 3: the "from" price counts the extra businesses ─── */

function offerPlan(key: 'starter' | 'growth' | 'scale', locale: 'tr' | 'en'): OfferPlan {
  const c = LEGACY_PLAN_CATALOG.find((p) => p.key === key)!;
  return {
    id: key,
    name: locale === 'tr' ? c.nameTr : c.nameEn,
    moduleKeys: [...c.moduleKeys],
    maxBusinesses: c.maxBusinesses,
    sortOrder: c.sortOrder,
    priceMonthly: c.priceUsd,
    tryPrices:
      locale === 'tr'
        ? { monthly: c.priceTry, listMonthly: c.priceTry, yearlyTotal: c.priceYearlyTry, yearlyMonthly: Math.round(c.priceYearlyTry / 12) }
        : null,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: c.priceUsd },
    extraBusiness: c.maxExtraBusinesses
      ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
      : null,
    contactSales: c.contactSales,
  } as OfferPlan;
}

test('two businesses on Başlangıç cost two times the per-business price', () => {
  for (const locale of ['tr', 'en'] as const) {
    const plans = (['starter', 'growth', 'scale'] as const).map((k) => offerPlan(k, locale));
    const cheapest = cheapestPlanFor(plans, { minBusinesses: 2 })!;
    assert.equal(cheapest.id, 'starter');
    const price = formatPlanPrice(cheapest, locale, 2);
    if (locale === 'tr') assert.equal(price.replace(/\s/g, ''), '₺998');
    else assert.equal(price, '$20');
  }
});

test('Franchise (contact sales) is never the cheapest buy', () => {
  const plans = (['starter', 'growth', 'scale'] as const).map((k) => offerPlan(k, 'tr'));
  assert.equal(cheapestPlanFor(plans, { module: 'googleReviews' }), null);
  assert.deepEqual(
    plansFor(plans, { module: 'googleReviews' }).map((p) => p.id),
    ['scale'],
  );
});

test('feature plan note keeps Franchise out of the "from" price', () => {
  const src = read('src/components/marketing/FeaturePageLayout.tsx');
  assert.match(src, /filter\(\(p\) => !p\.contactSales\)/);
  assert.match(src, /SELF_SERVE_MAX_BUSINESSES/);
});

/* ─── Finding 4: branch switching and the branch report are not sold as Büyüme ─── */

const BRANCH_TOOL_CLAIMS = [
  'Şubeler arası geçiş, şube raporu',
  'şube araçları',
  'Switching between branches, branch report',
  'branch tools',
];

test('catalog bullets never sell branch tools as a plan feature', () => {
  for (const plan of PLAN_CATALOG) {
    for (const line of [...plan.featuresTr, ...plan.featuresEn]) {
      assert.ok(!/şube raporu|branch report|arası geçiş|switching/i.test(line), `ungated branch tool sold in ${plan.key}: ${line}`);
    }
  }
});

test('no surface sells branch switching or the branch report as a plan feature', () => {
  for (const path of [
    'src/lib/plan-catalog.ts',
    'src/app/[locale]/pricing/page.tsx',
    'src/components/marketing/PlanComparisonTable.tsx',
    'prisma/migrations/20261206090000_plan_catalog_refresh/migration.sql',
    'prisma/migrations/20261207090000_plan_extra_businesses/migration.sql',
    'src/lib/seo/llms-txt.ts',
  ]) {
    const src = read(path);
    for (const claim of BRANCH_TOOL_CLAIMS) {
      assert.ok(!src.includes(claim), `${path}: ${claim}`);
    }
  }
});

/* ─── Finding 6: the plan picker does not promise the menu comes back published ─── */

test('picker note says the menu must be published again', () => {
  const note = BILLING_COPY['picker.dataKept'];
  assert.ok(!/kaldığı yerden/.test(note.tr));
  assert.ok(!/as it was/.test(note.en));
  assert.match(note.tr, /yayına almanız gerekir/);
  assert.match(note.en, /publish it again/);
});
