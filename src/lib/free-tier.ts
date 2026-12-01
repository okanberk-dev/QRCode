import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * The free plan (CLAUDE.md §15.2, "Ücretsiz paket"). Client-safe, no Prisma.
 *
 * When the 14-day trial or a paid card period ends without a payment, an
 * owner with at most one business keeps using the panel on the free plan
 * (`User.plan = 'free'`): one business, reviews sent to Google only, and no
 * paid modules (menu, Pulse AI, AI analytics, surveys, loyalty card, other
 * review platforms). An owner with more businesses has to choose a paid plan
 * to open the panel again (src/lib/free-tier-server.ts). Data is never deleted.
 */
export const FREE_PLAN = 'free';

export const FREE_TIER = {
  maxBusinesses: 1,
  moduleKeys: [] as PlanModuleKey[],
  nameTr: 'Ücretsiz',
  nameEn: 'Free',
  featuresTr: [
    'Tek işletme',
    'Sınırsız QR kod, masa etiketi ve ekip üyesi',
    'Yalnız Google yorum sayfasına yönlendirme',
    'Düşük puanda e-posta uyarısı ve haftalık özet',
    'Geri bildirim kutusu ve e-postayla yanıt',
    'Analitik raporlar',
  ],
  featuresEn: [
    'One business',
    'Unlimited QR codes, table labels and team members',
    'Links to the Google review page only',
    'E-mail alert for low ratings and a weekly summary',
    'Feedback inbox and e-mail replies',
    'Analytics reports',
  ],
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
      ? 'If you do not pay, your account continues on the free plan: one business and links to Google only. The menu, Pulse AI, loyalty card, surveys and other review platforms turn off. Your data is not deleted.'
      : 'Ödeme yapmazsanız hesabınız ücretsiz pakette devam eder: tek işletme ve yalnız Google yönlendirmesi. Menü, Pulse AI, sadakat kartı, anketler ve diğer yorum platformları kapanır. Verileriniz silinmez.';
  }
  return locale === 'en'
    ? 'The free plan covers one business. As you have more, the panel closes until you choose a plan. Your data is not deleted.'
    : 'Ücretsiz paket tek işletmeyi kapsar. Birden çok işletmeniz olduğu için panel, bir paket seçene kadar kapanır. Verileriniz silinmez.';
}
