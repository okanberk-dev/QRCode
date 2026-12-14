import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Recommended package lineup (CLAUDE.md §15.2 "Modüler fiyat"). Client-safe:
 * no Prisma. The seed route and the data migrations use these values;
 * admins can still change everything in /admin/plans afterwards. Changing a
 * value here needs a new data migration (copy of
 * prisma/migrations/20261214090000_genel_plan), otherwise
 * tests/plan-catalog-migration.test.ts fails.
 *
 * Strategy (2026-12-14, user decision): the 14-day trial opens every module;
 * when it ends the account continues on Genel, the free core plan (one
 * business, the review loop, Google only). Every module is then bought one by
 * one for a monthly price (src/lib/module-addons.ts, table `module_addons`);
 * every further business has a monthly price, up to
 * SELF_SERVE_MAX_BUSINESSES. Franchise has no list price: a meeting sets the
 * price, an admin bills it (`contactSales`). Başlangıç and Büyüme are no longer
 * sold (RETIRED_PLAN_MATCH_NAMES); their subscribers renew at their own price.
 *
 * Every bullet below must stay true for today's product.
 */
export interface CatalogPlan {
  key: 'genel' | 'scale';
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
  /** Contact-sales plan (Franchise): no public price, a meeting instead of a card payment. */
  contactSales: boolean;
  sortOrder: number;
}

/**
 * What Genel (the free core plan) includes: the review loop every account
 * keeps after the trial. Also the free plan's bullets (src/lib/free-tier.ts).
 */
export const GENEL_FEATURES_TR = [
  'Sınırsız QR kod, masa etiketi ve ekip üyesi',
  'Google yorum sayfasına yönlendirme ve özel geri bildirim formu',
  'Düşük puanda anında e-posta uyarısı ve haftalık özet',
  'Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları',
  'Google profil analizi ve müşteri listesi',
  'Analitik raporlar ve CSV dışa aktarma',
];
export const GENEL_FEATURES_EN = [
  'Unlimited QR codes, table labels and team members',
  'Links to your Google review page and a private feedback form',
  'Instant e-mail alert for low ratings and a weekly summary',
  'Feedback inbox, e-mail replies and reply templates',
  'Google profile check and customer list',
  'Analytics reports and CSV export',
];

export const PLAN_CATALOG: readonly CatalogPlan[] = [
  {
    key: 'genel',
    matchNames: ['general'],
    nameTr: 'Genel',
    nameEn: 'General',
    descriptionTr: 'Yorum akışının çekirdeği ücretsiz. İhtiyacınız olan modülleri tek tek ekleyin.',
    descriptionEn: 'The core review flow is free. Add only the modules you need, one by one.',
    priceTry: 0,
    priceYearlyTry: 0,
    priceUsd: 0,
    priceYearlyUsd: 0,
    // One business free; every further business has a monthly price, up to
    // SELF_SERVE_MAX_BUSINESSES; above that, the Franchise plan (a meeting).
    maxBusinesses: 1,
    extraBusinessPriceTry: 499,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 9,
    // No module included: each one is a paid add-on (module_addons).
    moduleKeys: [],
    featuresTr: GENEL_FEATURES_TR,
    featuresEn: GENEL_FEATURES_EN,
    isFeatured: true,
    contactSales: false,
    sortOrder: 10,
  },
  {
    key: 'scale',
    // Older rows are named Scale or Pro (the 2026-12 migration renamed them).
    matchNames: ['franchise', 'scale', 'pro'],
    nameTr: 'Franchise',
    nameEn: 'Franchise',
    descriptionTr: 'Franchise ve çok şubeli zincirler için: tüm modüller, sınırsız şube ve birebir kurulum.',
    descriptionEn: 'For franchises and multi-branch chains: every module, unlimited branches and one-to-one onboarding.',
    // No list price: an admin bills the agreed amount (MemberBillingModal).
    priceTry: 0,
    priceYearlyTry: 0,
    priceUsd: 0,
    priceYearlyUsd: 0,
    maxBusinesses: null,
    extraBusinessPriceTry: null,
    extraBusinessPriceUsd: null,
    maxExtraBusinesses: null,
    moduleKeys: ['externalPlatforms', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'googleReviews'],
    featuresTr: [
      'Tüm modüller, sınırsız şube',
      'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
      'Kurulumda birebir destek ve öncelikli destek',
      'Tüm şubeler tek hesapta, tek faturada',
    ],
    featuresEn: [
      'Every module, unlimited branches',
      'Reply to Google reviews from the panel (once Google opens access)',
      'One-to-one onboarding and priority support',
      'All branches in one account, on one invoice',
    ],
    isFeatured: false,
    contactSales: true,
    sortOrder: 30,
  },
];

/**
 * Plans that are no longer sold (2026-12-14): Başlangıç and Büyüme, matched by
 * English name. The migration and "Önerilen yapıyı uygula" set them inactive;
 * rows stay so subscription links survive, and a subscriber renews their own
 * plan (src/lib/billing/plan-availability.ts).
 */
export const RETIRED_PLAN_MATCH_NAMES: readonly string[] = ['starter', 'growth'];

/** True for the catalog's free base plan (Genel): card-paid, no own price, modules sold one by one. */
export function isFreeBasePlanRow(row: {
  priceTry: number;
  priceUsd?: number | null;
  contactSales?: boolean | null;
  paymentProvider?: string | null;
  modulesManaged?: boolean | null;
}): boolean {
  return (
    row.priceTry === 0 &&
    (row.priceUsd ?? 0) === 0 &&
    row.contactSales !== true &&
    row.paymentProvider === 'paynkolay' &&
    row.modulesManaged === true
  );
}

/** Self-serve plans cover up to this many businesses; above it, the Franchise plan. */
export const SELF_SERVE_MAX_BUSINESSES = 10;

/**
 * Where "Görüşme planlayın" goes (locale prefix added by the caller). The
 * contact form reads `konu=franchise` and prefills a meeting request.
 */
export const FRANCHISE_CONTACT_PATH = '/contact?konu=franchise';

/**
 * Fields the catalog owns. "Önerilen yapıyı uygula" and the 2026-12 data
 * migration write only these on an existing plan; discount, button, visibility,
 * payment provider and order stay as the admin set them.
 */
/** The catalog fields a plan row is written from (the key and match names stay out). */
export type CatalogPlanData = Omit<CatalogPlan, 'key' | 'matchNames'>;

export function catalogOwnedPlanData(plan: CatalogPlanData) {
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
    contactSales: plan.contactSales,
  };
}

/** Full row data for `prisma.subscriptionPlan.create` (a missing tier). */
export function catalogPlanData(plan: CatalogPlanData) {
  return {
    ...catalogOwnedPlanData(plan),
    period: 'month',
    buttonTextTr: plan.contactSales ? 'Görüşme planlayın' : 'Ücretsiz başlayın',
    buttonTextEn: plan.contactSales ? 'Book a meeting' : 'Start for free',
    buttonHref: plan.contactSales ? FRANCHISE_CONTACT_PATH : '/auth/register',
    isActive: true,
    isFeatured: plan.isFeatured,
    sortOrder: plan.sortOrder,
    discountActive: false,
    paymentProvider: plan.contactSales ? 'manual' : 'paynkolay',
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

/**
 * The plans' business rule in one sentence (/features/multi-location,
 * llms.txt): one business free on Genel, each further business has a monthly
 * price up to the self-serve cap, Franchise above it.
 */
export function businessLimitsSentence(locale: 'tr' | 'en', extraMonthly?: string | null): string {
  const n = SELF_SERVE_MAX_BUSINESSES;
  const price = extraMonthly ? (locale === 'tr' ? ` aylık ${extraMonthly}` : ` ${extraMonthly}/mo`) : '';
  return locale === 'tr'
    ? `Genel pakette bir işletme ücretsizdir; her ek işletme${price ? price + ' ile' : ' aylık ücretle'} eklenir, ${n} işletmeye kadar kartla ödenir. Franchise ve ${n} işletmeden büyük zincirler için fiyatı görüşmede belirleriz.`
    : `One business is free on the General plan; each further business is added${price ? ' for' + price : ' for a monthly price'}, up to ${n} businesses paid by card. For franchises and chains with more than ${n} businesses, the Franchise plan's price is agreed in a meeting.`;
}
