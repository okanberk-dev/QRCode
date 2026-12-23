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

/** Modules an owner adds one by one; the other two have a sentence of their own. */
type AddedModuleKey = Exclude<PlanModuleKey, 'attendance' | 'googleReviews'>;

/** Lapse wording order (the menu first: what owners use most). */
const LAPSE_ORDER: readonly AddedModuleKey[] = [
  'menu',
  'pulseAi',
  'loyalty',
  'surveys',
  'externalPlatforms',
  'aiAnalytics',
];

const LAPSE_NAMES: Record<AddedModuleKey, { tr: string; en: string }> = {
  menu: { tr: 'menü', en: 'the menu' },
  pulseAi: { tr: 'Pulse AI', en: 'Pulse AI' },
  loyalty: { tr: 'sadakat kartı', en: 'the loyalty card' },
  surveys: { tr: 'anketler', en: 'surveys' },
  externalPlatforms: { tr: 'diğer yorum platformları', en: 'other review platforms' },
  aiAnalytics: { tr: 'AI analitik', en: 'AI analytics' },
};

/** What turns off when nothing tells otherwise (every trial module). */
const DEFAULT_CLOSING: readonly PlanModuleKey[] = ['menu', 'pulseAi', 'loyalty', 'surveys', 'externalPlatforms', 'aiAnalytics', 'attendance'];

/**
 * Staff hours when the free plan begins: never sold alone, so "add it" would
 * point at a purchase that does not exist. Whatever is bought opens them.
 */
export const STAFF_HOURS_LAPSE = {
  tr: 'Mesai takibi ücretsiz pakette kapanır; herhangi bir modül ya da ek işletme eklediğinizde yeniden açılır.',
  en: 'Staff hours turn off on the free plan and come back when you add any module or an extra business.',
} as const;

/** Not sold either (CLAUDE.md §5.2): it only says that it turns off. */
const GOOGLE_REPLIES_LAPSE = {
  tr: 'Google yorumlarına panelden yanıt da kapanır.',
  en: 'Replying to Google reviews from the panel turns off too.',
} as const;

function joinNames(names: readonly string[], locale: 'tr' | 'en'): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${locale === 'en' ? 'and' : 've'} ${names[names.length - 1]}`;
}

/**
 * What happens when the trial or a paid period ends without payment, for the
 * owner's business count. Used in e-mails, banners and the pricing page.
 * `modules` (src/lib/module-overrides.ts modulesClosingOn / modulesPinnedOn):
 * the modules that are on now and would turn off, and the ones an admin
 * pinned on (they stay). Without it the sentence names every trial module.
 */
export function afterLapseSentence(
  businessCount: number,
  locale: 'tr' | 'en',
  modules?: { closing: readonly string[]; kept?: readonly string[] } | null,
): string {
  const en = locale === 'en';
  const closing: readonly string[] = modules?.closing ?? DEFAULT_CLOSING;
  const googleOnly = !(modules?.kept ?? []).includes('externalPlatforms');
  const names = LAPSE_ORDER.filter((k) => closing.includes(k)).map((k) => LAPSE_NAMES[k][locale]);
  const others = [
    ...(closing.includes('googleReviews') ? [GOOGLE_REPLIES_LAPSE[locale]] : []),
    ...(closing.includes('attendance') ? [STAFF_HOURS_LAPSE[locale]] : []),
  ].map((sentence) => ` ${sentence}`).join('');
  const list = joinNames(names, locale);
  const List = en ? `${list.charAt(0).toUpperCase()}${list.slice(1)}` : `${list.charAt(0).toLocaleUpperCase('tr-TR')}${list.slice(1)}`;
  const single = businessCount <= FREE_TIER.maxBusinesses;
  if (en) {
    const head = single
      ? `If you do not pay, your account continues on the free General plan: one business${googleOnly ? ' and links to Google only' : ''}.`
      : `If you do not pay, your account continues on the free General plan: all your businesses stay open${googleOnly ? ' and reviews go to Google only' : ''}.`;
    const off =
      names.length === 0
        ? ''
        : ` ${List} will turn off until you add ${names.length === 1 ? 'that module' : 'them one by one'}${single ? '' : '; adding a new business is paid'}.`;
    const extra = names.length === 0 && !single ? ' Adding a new business is paid.' : '';
    return `${head}${off}${extra}${others} Your data is not deleted.`;
  }
  const head = single
    ? `Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tek işletme${googleOnly ? ' ve yalnız Google yönlendirmesi' : ''}.`
    : `Ödeme yapmazsanız hesabınız ücretsiz Genel pakette devam eder: tüm işletmeleriniz açık kalır${googleOnly ? ", yorumlar yalnız Google'a yönlendirilir" : ''}.`;
  const off =
    names.length === 0 ? '' : ` ${List}, ${names.length === 1 ? 'siz' : 'tek tek'} ekleyene kadar kapanır${single ? '' : '; yeni işletme eklemek ücretlidir'}.`;
  const extra = names.length === 0 && !single ? ' Yeni işletme eklemek ücretlidir.' : '';
  return `${head}${off}${extra}${others} Verileriniz silinmez.`;
}
