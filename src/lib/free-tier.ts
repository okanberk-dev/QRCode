import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { GENEL_FEATURES_EN, GENEL_FEATURES_TR } from '@/lib/plan-catalog';

/**
 * The free plan = Genel without paid extras (CLAUDE.md §15.2 "Modüler fiyat").
 * Client-safe, no Prisma.
 *
 * The 14-day trial opens every module. When the trial or a paid card period
 * ends without a payment, every owner continues on Genel (`User.plan =
 * 'free'`, 2026-12-14 user decision): the businesses they already have stay
 * open, reviews go to Google only, no paid module. Genel includes one
 * business; a new one beyond what the owner already has is paid for
 * (src/lib/plan-limits.ts). Each module (menu, Pulse AI, AI analytics,
 * surveys, loyalty card, other review platforms) is bought one by one; a
 * payment moves the owner to a card subscription on the Genel plan row and
 * covers every business they have (the checkout's plan size rule). Data is
 * never deleted.
 */
export const FREE_PLAN = 'free';

export const FREE_TIER = {
  maxBusinesses: 1,
  moduleKeys: [] as PlanModuleKey[],
  nameTr: 'Genel',
  nameEn: 'General',
  featuresTr: ['1 işletme dahil', ...GENEL_FEATURES_TR],
  featuresEn: ['One business included', ...GENEL_FEATURES_EN],
} as const;

/**
 * Businesses an owner on the free plan keeps without paying: the one Genel
 * includes, or every business they already had when they moved to it (a
 * multi-business owner is never locked out). Adding one more is paid.
 */
export function freeTierCoveredBusinesses(businessCount: number): number {
  const n = Number.isFinite(businessCount) ? Math.floor(businessCount) : 0;
  return Math.max(FREE_TIER.maxBusinesses, n);
}

/**
 * What happens when the trial or a paid period ends without payment, for the
 * owner's business count. Used in e-mails, banners and the pricing page.
 */
export function afterLapseSentence(businessCount: number, locale: 'tr' | 'en'): string {
  if (businessCount <= FREE_TIER.maxBusinesses) {
    return locale === 'en'
      ? 'If you do not pay, your account continues on the free General plan: one business and links to Google only. The menu, Pulse AI, loyalty card, surveys and other review platforms turn off until you add them one by one. Your data is not deleted.'
      : 'Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tek işletme ve yalnız Google yönlendirmesi. Menü, Pulse AI, sadakat kartı, anketler ve diğer yorum platformları, tek tek ekleyene kadar kapanır. Verileriniz silinmez.';
  }
  return locale === 'en'
    ? 'If you do not pay, your account continues on the free General plan: all your businesses stay open and reviews go to Google only. The menu, Pulse AI, loyalty card, surveys and other review platforms turn off until you add them one by one; adding a new business is paid. Your data is not deleted.'
    : 'Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tüm işletmeleriniz açık kalır, yorumlar yalnız Google\'a yönlendirilir. Menü, Pulse AI, sadakat kartı, anketler ve diğer yorum platformları, tek tek ekleyene kadar kapanır; yeni işletme eklemek ücretlidir. Verileriniz silinmez.';
}
