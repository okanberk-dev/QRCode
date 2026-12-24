import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Recommended package lineup (CLAUDE.md §15.2). Client-safe: no Prisma. The
 * seed route and the data migrations use these values; admins can still change
 * everything in /admin/plans afterwards. Changing a value here needs a new
 * data migration (copy of prisma/migrations/20261226090000_standard_premium_plans),
 * otherwise tests/plan-catalog-migration.test.ts fails.
 *
 * Strategy (2026-12-24, user decision): the smallest membership is 600 TL a
 * month. Two paid packages, Standart and Premium, each for one business plus a
 * monthly price for every further one, up to SELF_SERVE_MAX_BUSINESSES.
 * Premium is exactly what the 14-day trial opens. Franchise has no list price:
 * a meeting sets it, an admin bills it (`contactSales`). Single modules are not
 * sold any more. Without a payment the account goes on with free use, which is
 * not a package (src/lib/free-tier.ts). Genel, Başlangıç and Büyüme are off
 * sale (RETIRED_PLAN_MATCH_NAMES); their subscribers renew at their own price.
 *
 * Every bullet below must stay true for today's product.
 */
export interface CatalogPlan {
  key: 'standard' | 'premium' | 'scale';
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
  /** Staff hours are never listed: they come with every paid membership (MEMBERSHIP_MODULES). */
  moduleKeys: PlanModuleKey[];
  featuresTr: string[];
  featuresEn: string[];
  isFeatured: boolean;
  /** Contact-sales plan (Franchise): no public price, a meeting instead of a card payment. */
  contactSales: boolean;
  sortOrder: number;
}

export const PLAN_CATALOG: readonly CatalogPlan[] = [
  {
    key: 'standard',
    matchNames: ['standard'],
    nameTr: 'Standart',
    nameEn: 'Standard',
    descriptionTr: 'Menünüz, personel giriş çıkışınız ve müşteri yorumlarınız tek pakette.',
    descriptionEn: 'Your menu, staff hours and customer reviews in one package.',
    priceTry: 600,
    priceYearlyTry: 6000,
    priceUsd: 12,
    priceYearlyUsd: 120,
    maxBusinesses: 1,
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 9,
    moduleKeys: ['externalPlatforms', 'menu', 'surveys'],
    featuresTr: [
      'Mesai takibi: kapıdaki QR kodla personel giriş çıkışı, vardiya planı ve haftalık rapor',
      'Dijital QR menü: elinizdeki menünün fotoğrafından kurulur, fiyat değişince QR kod aynı kalır',
      'Google dışında 9 platformdaki yorum sayfanıza yönlendirme: Yemeksepeti, Getir, Booking.com ve diğerleri',
      'Müşteri anketleri: hazır şablonlar, QR kodla paylaşım, sonuçlar panelde',
      'QR ile puan ve özel geri bildirim, düşük puanda anında uyarı, e-postayla yanıt',
      'Analitik raporlar, müşteri listesi ve Google profil analizi',
      'Sınırsız QR kod ve ekip üyesi',
    ],
    featuresEn: [
      'Staff hours: staff check in and out with the QR code at the door, with a shift plan and a weekly report',
      'Digital QR menu: set up from a photo of your menu; when a price changes, the QR code stays the same',
      'Links to your review pages on 9 platforms besides Google: Tripadvisor, Booking.com, Airbnb and others',
      'Customer surveys: ready-made templates, shared by QR code, results in the panel',
      'QR ratings and private feedback, instant alerts for low ratings, replies by e-mail',
      'Analytics reports, a customer list and a Google profile check',
      'Unlimited QR codes and team members',
    ],
    isFeatured: false,
    contactSales: false,
    sortOrder: 10,
  },
  {
    key: 'premium',
    matchNames: ['premium'],
    nameTr: 'Premium',
    nameEn: 'Premium',
    descriptionTr: 'Müşterisini sadakat kartıyla tutan, geri bildirimlere yapay zekâ desteğiyle yanıt veren işletmeler için.',
    descriptionEn: 'For businesses that keep customers with a loyalty card and answer feedback with the help of AI.',
    priceTry: 900,
    priceYearlyTry: 9000,
    priceUsd: 18,
    priceYearlyUsd: 180,
    maxBusinesses: 1,
    extraBusinessPriceTry: 500,
    extraBusinessPriceUsd: 10,
    maxExtraBusinesses: 9,
    // Exactly the modules the trial opens (tests/standard-premium-plans.test.ts).
    moduleKeys: ['externalPlatforms', 'menu', 'surveys', 'loyalty', 'pulseAi', 'aiAnalytics'],
    featuresTr: [
      'Standart paketindeki her şey',
      'Dijital sadakat kartı: damga ya da puan; müşteriniz uygulama indirmez',
      'Bütün şubelerinizde geçen tek sadakat kartı',
      'Pulse AI: geri bildirimlere yanıt taslağı; siz onaylamadan gönderilmez',
      'AI analitik: yorumlarda öne çıkan konular ve haftalık içgörü',
      'Google işletme profiliniz için yapay zekâ analizi',
    ],
    featuresEn: [
      'Everything in Standard',
      'Digital loyalty card: stamps or points; your customers install no app',
      'One loyalty card that works in all your branches',
      'Pulse AI: reply drafts for feedback; nothing is sent without your approval',
      'AI analytics: the topics that come up in reviews and a weekly insight',
      'An AI check of your Google Business Profile',
    ],
    isFeatured: true,
    contactSales: false,
    sortOrder: 20,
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
 * Plans that are no longer sold, matched by English name: Başlangıç and Büyüme
 * (2026-12-14) and Genel, the free base plan whose modules were bought one by
 * one (2026-12-24). The migration and "Önerilen yapıyı uygula" set them
 * inactive; rows stay so subscription links survive, and a subscriber renews
 * their own plan with what they already pay for
 * (src/lib/billing/plan-availability.ts, src/lib/module-addons.ts).
 */
export const RETIRED_PLAN_MATCH_NAMES: readonly string[] = ['starter', 'growth', 'general'];

/**
 * True for Genel's row, the retired free base plan: card-paid, no own price;
 * its subscribers pay for their add-on modules and extra businesses only.
 */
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
 * llms.txt): a paid plan covers one business, each further one has a monthly
 * price up to the self-serve cap, Franchise above it.
 */
export function businessLimitsSentence(locale: 'tr' | 'en', extraMonthly?: string | null): string {
  const n = SELF_SERVE_MAX_BUSINESSES;
  return locale === 'tr'
    ? `Standart ve Premium paketleri bir işletmeyi kapsar; her ek işletme ${extraMonthly ? `aylık ${extraMonthly} ile` : 'aylık ücretle'} eklenir, ${n} işletmeye kadar kartla ödersiniz. Franchise yapıları ve ${n} işletmeden büyük zincirler için fiyatı görüşmede belirleriz.`
    : `The Standard and Premium plans cover one business; each further business is added for ${extraMonthly ? `${extraMonthly} a month` : 'a monthly price'}, and you can pay by card for up to ${n} businesses. For franchises and chains with more than ${n} businesses, the price is agreed in a meeting.`;
}
