import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { GENEL_FEATURES_EN, GENEL_FEATURES_TR } from '@/lib/plan-catalog';

/**
 * The free plan = Genel without paid extras (CLAUDE.md §15.2 "Modüler fiyat").
 * Client-safe, no Prisma.
 *
 * The 14-day trial opens every module. When the trial or a paid card period
 * ends without a payment, an owner with at most one business continues on
 * Genel (`User.plan = 'free'`): one business, reviews sent to Google only,
 * no paid module. Each module (menu, Pulse AI, AI analytics, surveys, loyalty
 * card, other review platforms) is then bought one by one; a payment moves
 * the owner to a card subscription on the Genel plan row. An owner with more
 * businesses pays for the extra ones (or chooses Franchise) to open the panel
 * again (src/lib/free-tier-server.ts). Data is never deleted.
 */
export const FREE_PLAN = 'free';

export const FREE_TIER = {
  maxBusinesses: 1,
  moduleKeys: [] as PlanModuleKey[],
  nameTr: 'Genel',
  nameEn: 'General',
  featuresTr: ['Tek işletme', ...GENEL_FEATURES_TR],
  featuresEn: ['One business', ...GENEL_FEATURES_EN],
} as const;

/** True when an owner with this many businesses can stay on the free plan. */
export function freeTierEligible(businessCount: number): boolean {
  return businessCount <= FREE_TIER.maxBusinesses;
}

/**
 * What happens when the trial or a paid period ends without payment, for the
 * owner's business count. Used in e-mails, banners and the pricing page.
 */
export function afterLapseSentence(businessCount: number, locale: 'tr' | 'en'): string {
  if (freeTierEligible(businessCount)) {
    return locale === 'en'
      ? 'If you do not pay, your account continues on the free General plan: one business and links to Google only. The menu, Pulse AI, loyalty card, surveys and other review platforms turn off until you add them one by one. Your data is not deleted.'
      : 'Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tek işletme ve yalnız Google yönlendirmesi. Menü, Pulse AI, sadakat kartı, anketler ve diğer yorum platformları, tek tek ekleyene kadar kapanır. Verileriniz silinmez.';
  }
  return locale === 'en'
    ? 'The free General plan covers one business. As you have more, the panel closes until you pay for the extra businesses or choose Franchise. Your data is not deleted.'
    : 'Ücretsiz Genel paket tek işletmeyi kapsar. Birden çok işletmeniz olduğu için panel, ek işletmeleri ödeyene ya da Franchise seçene kadar kapanır. Verileriniz silinmez.';
}
