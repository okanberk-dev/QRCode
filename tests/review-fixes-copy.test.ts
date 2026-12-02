import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAN_CATALOG, SELF_SERVE_MAX_BUSINESSES, businessLimitsSentence } from '../src/lib/plan-catalog';
import { cheapestPlanFor, plansFor, formatPlanPrice, type OfferPlan } from '../src/lib/plan-offer';
import { BILLING_COPY } from '../src/lib/billing/billing-copy';

// Copy fixes from the package review (CLAUDE.md §15.2): business limits with
// extra businesses, the "from" price of the multi-location plan note, branch
// tools that every plan has, and the plan picker note about the menu.

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/* ─── Finding 2: business limits include extra businesses ─── */

test('business limits sentence: per business up to the self-serve cap, Franchise above', () => {
  const tr = businessLimitsSentence('tr');
  const en = businessLimitsSentence('en');
  assert.match(tr, /işletme başınadır/);
  assert.match(tr, new RegExp(`${SELF_SERVE_MAX_BUSINESSES} işletmeye kadar`));
  assert.match(tr, /Franchise/);
  assert.match(en, /per business/);
  assert.match(en, /Franchise/);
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
  const c = PLAN_CATALOG.find((p) => p.key === key)!;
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

test('Büyüme bullets keep only the gated part (one loyalty card across branches)', () => {
  const growth = PLAN_CATALOG.find((p) => p.key === 'growth')!;
  assert.ok(growth.featuresTr.includes('Şubelerde ortak sadakat kartı'));
  assert.ok(growth.featuresEn.includes('One loyalty card across your branches'));
  assert.ok(growth.moduleKeys.includes('loyalty'), 'the shared card needs the loyalty module');
  for (const line of [...growth.featuresTr, ...growth.featuresEn]) {
    assert.ok(!/şube raporu|branch report|arası geçiş|switching/i.test(line), `ungated branch tool sold as Growth: ${line}`);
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
  const pricing = read('src/app/[locale]/pricing/page.tsx');
  assert.ok(pricing.includes('işletmeler arası geçiş ve şube raporu her pakette açıktır'));
  assert.ok(pricing.includes('switching between them and the branch report are open on every plan'));
});

/* ─── Finding 6: the plan picker does not promise the menu comes back published ─── */

test('picker note says the menu must be published again', () => {
  const note = BILLING_COPY['picker.dataKept'];
  assert.ok(!/kaldığı yerden/.test(note.tr));
  assert.ok(!/as it was/.test(note.en));
  assert.match(note.tr, /yayına almanız gerekir/);
  assert.match(note.en, /publish it again/);
});
