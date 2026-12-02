import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Recommended package lineup (CLAUDE.md §15.2 "Paket stratejisi"). Client-safe:
 * no Prisma. The seed route and the data migrations use these values;
 * admins can still change everything in /admin/plans afterwards. Changing a
 * value here needs a new data migration (copy of
 * prisma/migrations/20261206090000_plan_catalog_refresh), otherwise
 * tests/plan-catalog-migration.test.ts fails.
 *
 * Strategy in one line: the plans differ by how many businesses they cover
 * (enforced in src/lib/plan-limits.ts) and by which modules they switch on
 * (enforced in src/lib/plan-modules.ts). The core review loop (QR, review
 * links, private feedback, alerts, replies, analytics) is in every plan.
 *
 * Every bullet below must stay true for today's product; tier bullets only
 * name modules the plan really switches on. The business count is not a
 * bullet — the pricing card prints it from `maxBusinesses`.
 */
export interface CatalogPlan {
  key: 'starter' | 'growth' | 'scale';
  /** English names the migration and the seed use to find an existing row. */
  matchNames: readonly string[];
  nameTr: string;
  nameEn: string;
  descriptionTr: string;
  descriptionEn: string;
  priceTry: number;
  priceYearlyTry: number;
  priceUsd: number;
  priceYearlyUsd: number;
  maxBusinesses: number | null;
  /** Monthly price of one extra business (TL / USD; yearly = 10 months), null = no add-on. */
  extraBusinessPriceTry: number | null;
  extraBusinessPriceUsd: number | null;
  /** How many extra businesses may be added on top of `maxBusinesses`. */
  maxExtraBusinesses: number | null;
  moduleKeys: PlanModuleKey[];
  featuresTr: string[];
  featuresEn: string[];
  isFeatured: boolean;
  sortOrder: number;
}

const CORE_TR = [
  'Sınırsız QR kod, masa etiketi ve ekip üyesi',
  '10 yorum platformuna yönlendirme, bağlantılar her gün kontrol edilir',
  'Düşük puanda anında e-posta uyarısı ve haftalık özet',
  'Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları',
  'Google profil analizi ve müşteri listesi',
  'Analitik raporlar ve CSV dışa aktarma',
];
const CORE_EN = [
  'Unlimited QR codes, table labels and team members',
  'Links to 10 review platforms, checked every day',
  'Instant e-mail alert for low ratings and a weekly summary',
  'Feedback inbox, e-mail replies and reply templates',
  'Google profile check and customer list',
  'Analytics reports and CSV export',
];

export const PLAN_CATALOG: readonly CatalogPlan[] = [
  {
    key: 'starter',
    matchNames: ['starter'],
    nameTr: 'Başlangıç',
    nameEn: 'Starter',
    descriptionTr: 'QR geri bildirim, yorum yönlendirme ve dijital menü; 1 işletme dahil, ek işletmeyle 3 işletmeye kadar.',
    descriptionEn: 'QR feedback, review links and a digital menu: 1 business included, up to 3 with extra businesses.',
    priceTry: 499,
    priceYearlyTry: 4990,
    priceUsd: 10,
    priceYearlyUsd: 100,
    maxBusinesses: 1,
    // One price per extra business in every plan (500 TL / $10 a month, CLAUDE.md §15.2).
    // 1 + 2 extra = 1.499 TL: from the second business on, Büyüme (999 TL, 3 businesses) is the better deal.
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 2,
    moduleKeys: ['externalPlatforms', 'menu'],
    featuresTr: [...CORE_TR, 'Dijital QR menü (12 stil) ve menü analitiği'],
    featuresEn: [...CORE_EN, 'Digital QR menu (12 styles) and menu analytics'],
    isFeatured: false,
    sortOrder: 10,
  },
  {
    key: 'growth',
    matchNames: ['growth'],
    nameTr: 'Büyüme',
    nameEn: 'Growth',
    descriptionTr: 'Yapay zekâ, sadakat kartı ve anketler; 3 işletme dahil, ek işletmeyle 9 işletmeye kadar.',
    descriptionEn: 'AI, a loyalty card and surveys: 3 businesses included, up to 9 with extra businesses.',
    priceTry: 999,
    priceYearlyTry: 9990,
    priceUsd: 20,
    priceYearlyUsd: 200,
    maxBusinesses: 3,
    // 3 + 6 extra = 3.999 TL: from the fourth extra business on, Zincir (2.499 TL, 10 businesses) is the better deal.
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 6,
    moduleKeys: ['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty'],
    featuresTr: [
      'Başlangıç paketindeki her şey',
      'Pulse AI yanıt taslakları',
      'Yapay zekâyla yorum temaları ve haftalık içgörü',
      'Dijital sadakat kartı: damga veya puan, kasa ekranı, NFC',
      'Müşteri anketleri',
      'Şubelerde ortak sadakat kartı',
    ],
    featuresEn: [
      'Everything in Starter',
      'Pulse AI reply drafts',
      'AI review themes and a weekly insight',
      'Digital loyalty card: stamps or points, counter screen, NFC',
      'Customer surveys',
      'One loyalty card across your branches',
    ],
    isFeatured: true,
    sortOrder: 20,
  },
  {
    key: 'scale',
    matchNames: ['scale', 'pro'],
    nameTr: 'Zincir',
    nameEn: 'Scale',
    descriptionTr: 'Şube sayısı artan zincirler ve gruplar için: 10 işletme dahil, ek işletmeyle 30 işletmeye kadar.',
    descriptionEn: 'For growing chains and groups: 10 businesses included, up to 30 with extra businesses.',
    priceTry: 2499,
    priceYearlyTry: 24990,
    priceUsd: 50,
    priceYearlyUsd: 500,
    maxBusinesses: 10,
    // 2.499 TL for ten businesses, 500 TL for each one after (up to 30).
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 20,
    moduleKeys: ['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'googleReviews'],
    featuresTr: [
      'Büyüme paketindeki her şey',
      'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
      'Öncelikli destek',
    ],
    featuresEn: [
      'Everything in Growth',
      'Reply to Google reviews from the panel (once Google opens access)',
      'Priority support',
    ],
    isFeatured: false,
    sortOrder: 30,
  },
];

/**
 * Fields the catalog owns. "Önerilen yapıyı uygula" and the 2026-12 data
 * migration write only these on an existing plan; discount, button, visibility,
 * payment provider and order stay as the admin set them.
 */
export function catalogOwnedPlanData(plan: CatalogPlan) {
  return {
    nameTr: plan.nameTr,
    nameEn: plan.nameEn,
    descriptionTr: plan.descriptionTr,
    descriptionEn: plan.descriptionEn,
    priceTry: plan.priceTry,
    priceYearlyTry: plan.priceYearlyTry,
    priceUsd: plan.priceUsd,
    priceYearlyUsd: plan.priceYearlyUsd,
    featuresTr: plan.featuresTr,
    featuresEn: plan.featuresEn,
    moduleKeys: plan.moduleKeys,
    modulesManaged: true,
    maxBusinesses: plan.maxBusinesses,
    extraBusinessPriceTry: plan.extraBusinessPriceTry,
    extraBusinessPriceUsd: plan.extraBusinessPriceUsd,
    maxExtraBusinesses: plan.maxExtraBusinesses,
  };
}

/** Full row data for `prisma.subscriptionPlan.create` (a missing tier). */
export function catalogPlanData(plan: CatalogPlan) {
  return {
    ...catalogOwnedPlanData(plan),
    period: 'month',
    buttonTextTr: 'Ücretsiz deneyin',
    buttonTextEn: 'Start free trial',
    buttonHref: '/auth/register',
    isActive: true,
    isFeatured: plan.isFeatured,
    sortOrder: plan.sortOrder,
    discountActive: false,
    paymentProvider: 'paynkolay',
  };
}

/**
 * Yearly price of one extra business: 10 months, the same "2 months free" rule
 * as the plans. Used by checkout, the pricing card and the billing summary.
 */
export function extraBusinessYearlyPrice(monthly: number): number {
  return monthly * 10;
}

/**
 * "1 işletme" / "3 işletme dahil" — printed on plan cards from `maxBusinesses`.
 * Not "up to": extra businesses can be added on top (CLAUDE.md §15.2).
 */
export function businessCountLabel(max: number, locale: 'tr' | 'en'): string {
  if (locale === 'en') return max === 1 ? '1 business' : `${max} businesses included`;
  return max === 1 ? '1 işletme' : `${max} işletme dahil`;
}

export interface CatalogBusinessLimit {
  key: CatalogPlan['key'];
  nameTr: string;
  nameEn: string;
  /** Businesses the plan price covers (`maxBusinesses`). */
  included: number;
  /** The most the plan reaches with paid extra businesses. */
  max: number;
}

/**
 * Business limits per catalog tier, cheapest tier first, and the most any plan
 * reaches with extra businesses (above it, the owner writes to us). Marketing
 * copy reads these instead of hard-coding "1 / 3 / 10".
 */
export function catalogBusinessLimits(): { tiers: CatalogBusinessLimit[]; max: number } {
  const tiers = [...PLAN_CATALOG]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((plan): CatalogBusinessLimit[] =>
      plan.maxBusinesses == null
        ? []
        : [
            {
              key: plan.key,
              nameTr: plan.nameTr,
              nameEn: plan.nameEn,
              included: plan.maxBusinesses,
              max: plan.maxBusinesses + (plan.maxExtraBusinesses ?? 0),
            },
          ],
    );
  return { tiers, max: Math.max(0, ...tiers.map((t) => t.max)) };
}

/** "3, 9 ve 30" / "3, 9 and 30". */
function joinList(items: readonly (string | number)[], locale: 'tr' | 'en'): string {
  const list = items.map(String);
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')}${locale === 'tr' ? ' ve ' : ' and '}${list[list.length - 1]}`;
}

/**
 * The plans' business limits in one sentence (/features/multi-location):
 * included businesses, the most with paid extra businesses, and the point
 * above which a business writes to us (the pricing page uses the same cap).
 */
export function businessLimitsSentence(locale: 'tr' | 'en'): string {
  const { tiers, max } = catalogBusinessLimits();
  const maxes = joinList(
    tiers.map((t) => t.max),
    locale,
  );
  if (locale === 'tr') {
    const included = joinList(
      tiers.map((t) => `${t.nameTr} paketine ${t.included}`),
      locale,
    );
    return `${included} işletme dahildir; ücretli ek işletmeyle sırasıyla ${maxes} işletmeye kadar çıkabilirsiniz. ${max} işletmeden fazlası için bizimle iletişime geçin.`;
  }
  const included = joinList(
    tiers.map((t, i) =>
      i === 0 ? `${t.nameEn} includes ${t.included} ${t.included === 1 ? 'business' : 'businesses'}` : `${t.nameEn} ${t.included}`,
    ),
    locale,
  );
  return `${included}; with paid extra businesses you can go up to ${maxes} respectively. For more than ${max} businesses, get in touch with us.`;
}
