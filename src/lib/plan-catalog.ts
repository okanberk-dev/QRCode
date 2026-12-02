import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Recommended package lineup (CLAUDE.md §15.2 "Paket stratejisi"). Client-safe:
 * no Prisma. The seed route and the data migrations use these values;
 * admins can still change everything in /admin/plans afterwards. Changing a
 * value here needs a new data migration (copy of
 * prisma/migrations/20261206090000_plan_catalog_refresh), otherwise
 * tests/plan-catalog-migration.test.ts fails.
 *
 * Strategy (2026-12): Başlangıç and Büyüme are priced per business (the plan
 * price covers one business, every further business costs the same, up to
 * SELF_SERVE_MAX_BUSINESSES); they differ by the modules they switch on
 * (src/lib/plan-modules.ts). Franchise has no list price: a meeting sets the
 * price, an admin bills it (`contactSales`). The core review loop (QR, review
 * links, private feedback, alerts, replies, analytics) is in every plan.
 *
 * Every bullet below must stay true for today's product; tier bullets only
 * name modules the plan really switches on.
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
  /** Contact-sales plan (Franchise): no public price, a meeting instead of a card payment. */
  contactSales: boolean;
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
    descriptionTr: 'QR geri bildirim, yorum yönlendirme ve dijital menü. Fiyat işletme başınadır.',
    descriptionEn: 'QR feedback, review links and a digital menu. Priced per business.',
    priceTry: 499,
    priceYearlyTry: 4990,
    priceUsd: 10,
    priceYearlyUsd: 100,
    // Per-business pricing (CLAUDE.md §15.2, 2026-12): the price covers one
    // business and every further business costs the same, up to
    // SELF_SERVE_MAX_BUSINESSES; above that, the Franchise plan (a meeting).
    maxBusinesses: 1,
    extraBusinessPriceTry: 499,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 9,
    moduleKeys: ['externalPlatforms', 'menu'],
    featuresTr: [...CORE_TR, 'Dijital QR menü (12 stil) ve menü analitiği'],
    featuresEn: [...CORE_EN, 'Digital QR menu (12 styles) and menu analytics'],
    isFeatured: false,
    contactSales: false,
    sortOrder: 10,
  },
  {
    key: 'growth',
    matchNames: ['growth'],
    nameTr: 'Büyüme',
    nameEn: 'Growth',
    descriptionTr: 'Yapay zekâ, sadakat kartı ve anketler. Fiyat işletme başınadır.',
    descriptionEn: 'AI, a loyalty card and surveys. Priced per business.',
    priceTry: 999,
    priceYearlyTry: 9990,
    priceUsd: 20,
    priceYearlyUsd: 200,
    maxBusinesses: 1,
    extraBusinessPriceTry: 999,
    extraBusinessPriceUsd: 20,
    maxExtraBusinesses: 9,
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
    contactSales: false,
    sortOrder: 20,
  },
  {
    key: 'scale',
    // Older rows are named Scale or Pro (the 2026-12 migration renames them).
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
      'Büyüme paketindeki her şey, sınırsız şube',
      'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
      'Kurulumda birebir destek ve öncelikli destek',
      'Tüm şubeler tek hesapta, tek faturada',
    ],
    featuresEn: [
      'Everything in Growth, unlimited branches',
      'Reply to Google reviews from the panel (once Google opens access)',
      'One-to-one onboarding and priority support',
      'All branches in one account, on one invoice',
    ],
    isFeatured: false,
    contactSales: true,
    sortOrder: 30,
  },
];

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
    contactSales: plan.contactSales,
  };
}

/** Full row data for `prisma.subscriptionPlan.create` (a missing tier). */
export function catalogPlanData(plan: CatalogPlan) {
  return {
    ...catalogOwnedPlanData(plan),
    period: 'month',
    buttonTextTr: plan.contactSales ? 'Görüşme planlayın' : 'Ücretsiz deneyin',
    buttonTextEn: plan.contactSales ? 'Book a meeting' : 'Start free trial',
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
 * llms.txt): per-business price up to the self-serve cap, Franchise above it.
 */
export function businessLimitsSentence(locale: 'tr' | 'en'): string {
  const n = SELF_SERVE_MAX_BUSINESSES;
  return locale === 'tr'
    ? `Başlangıç ve Büyüme paketlerinde fiyat işletme başınadır: her işletme paketin aylık fiyatı kadar eklenir, ${n} işletmeye kadar kartla ödenir. Franchise ve ${n} işletmeden büyük zincirler için fiyatı görüşmede belirleriz.`
    : `Starter and Growth are priced per business: each business adds the plan's monthly price, up to ${n} businesses paid by card. For franchises and chains with more than ${n} businesses, the Franchise plan's price is agreed in a meeting.`;
}
