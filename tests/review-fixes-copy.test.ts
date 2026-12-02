import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLAN_CATALOG, businessLimitsSentence, catalogBusinessLimits } from '../src/lib/plan-catalog';
import { plansFor, formatPlanPrice, monthlyPriceFor, type OfferPlan } from '../src/lib/plan-offer';
import { BILLING_COPY } from '../src/lib/billing/billing-copy';

// Copy fixes from the package review (CLAUDE.md §15.2): business limits with
// extra businesses, the "from" price of the multi-location plan note, branch
// tools that every plan has, and the plan picker note about the menu.

const ROOT = join(__dirname, '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/* ─── Finding 2: business limits include extra businesses ─── */

test('catalog business limits: included and with extra businesses', () => {
  const { tiers, max } = catalogBusinessLimits();
  assert.deepEqual(
    tiers.map((t) => [t.key, t.included, t.max]),
    [
      ['starter', 1, 3],
      ['growth', 3, 9],
      ['scale', 10, 30],
    ],
  );
  assert.equal(max, 30);
  for (const plan of PLAN_CATALOG) {
    const tier = tiers.find((t) => t.key === plan.key)!;
    assert.equal(tier.max, (plan.maxBusinesses ?? 0) + (plan.maxExtraBusinesses ?? 0));
  }
});

test('business limits sentence names the extras and the contact point above the largest plan', () => {
  const tr = businessLimitsSentence('tr');
  const en = businessLimitsSentence('en');
  assert.equal(
    tr,
    'Başlangıç paketine 1, Büyüme paketine 3 ve Zincir paketine 10 işletme dahildir; ücretli ek işletmeyle sırasıyla 3, 9 ve 30 işletmeye kadar çıkabilirsiniz. 30 işletmeden fazlası için bizimle iletişime geçin.',
  );
  assert.equal(
    en,
    'Starter includes 1 business, Growth 3 and Scale 10; with paid extra businesses you can go up to 3, 9 and 30 respectively. For more than 30 businesses, get in touch with us.',
  );
});

test('multi-location page reads its limits from the catalog, not hard-coded 10', () => {
  const src = read('src/app/[locale]/features/multi-location/page.tsx');
  assert.match(src, /businessLimitsSentence\('tr'\)/);
  assert.match(src, /businessLimitsSentence\('en'\)/);
  assert.match(src, /String\(LIMITS\.max\)/);
  for (const stale of ['10’dan fazla', 'more than 10', 'up to 10', "value: '10'", '10 işletmeye kadar']) {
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
    extraBusiness: {
      max: c.maxExtraBusinesses ?? 0,
      tryMonthly: c.extraBusinessPriceTry,
      usdMonthly: c.extraBusinessPriceUsd,
    },
  } as OfferPlan;
}

test('two businesses start at Başlangıç plus one extra business', () => {
  for (const locale of ['tr', 'en'] as const) {
    const plans = (['starter', 'growth', 'scale'] as const).map((k) => offerPlan(k, locale));
    const matching = plansFor(plans, { minBusinesses: 2 });
    assert.equal(matching[0].id, 'starter');
    const cheapest = matching.reduce((best, p) => (monthlyPriceFor(p, 2) < monthlyPriceFor(best, 2) ? p : best));
    assert.equal(cheapest.id, 'starter');
    const price = formatPlanPrice(cheapest, locale, 2);
    // 499 + 500 TL (one extra business, CLAUDE.md §15.2) = 10 + 10 USD.
    if (locale === 'tr') assert.equal(price.replace(/\s/g, ''), '₺999');
    else assert.equal(price, '$20');
  }
});

test('feature plan note passes the business count to the price', () => {
  const src = read('src/components/marketing/FeaturePageLayout.tsx');
  assert.match(src, /formatPlanPrice\(cheapest, locale, note\.minBusinesses\)/);
  assert.match(src, /monthlyPriceFor\(p, note\.minBusinesses\)/);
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
