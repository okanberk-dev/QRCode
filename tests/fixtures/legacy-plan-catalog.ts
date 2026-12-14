/**
 * The 2026-12 tiered catalog (Başlangıç / Büyüme / Franchise), kept as test
 * data after the move to the Genel model (CLAUDE.md §15.2 "Modüler fiyat",
 * 2026-12-14). The plan helpers still support priced, module-bundling plans
 * (an admin can create them, and retired plans keep their subscribers), so
 * the generic tests run on this lineup.
 */
import type { CatalogPlan } from '../../src/lib/plan-catalog';

export type LegacyCatalogPlan = Omit<CatalogPlan, 'key'> & { key: 'starter' | 'growth' | 'scale' };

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

export const LEGACY_PLAN_CATALOG: readonly LegacyCatalogPlan[] = [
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

