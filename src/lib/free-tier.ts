import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Free use: what an account keeps when nobody pays (CLAUDE.md §15.2).
 * Client-safe, no Prisma. It is not a package, has no price card and no row in
 * `subscription_plans`; this constant is its only source (panel, mails, pricing
 * page, structured data).
 *
 * The 14-day trial opens every module. When the trial or a paid card period
 * ends without a payment, the account stays open with every business it has
 * (`User.plan = 'free'`, 2026-12-14 user decision): the review loop goes on,
 * reviews go to Google only, no paid module. Modules and new businesses need a
 * package (Standart or Premium, src/lib/plan-catalog.ts) that covers every
 * business the owner has. Data is never deleted.
 */
export const FREE_PLAN = 'free';

export const FREE_TIER = {
  maxBusinesses: 1,
  moduleKeys: [] as PlanModuleKey[],
  nameTr: 'Ücretsiz kullanım',
  nameEn: 'Free use',
  featuresTr: [
    'İşletmeleriniz açık kalır',
    'Sınırsız değerlendirme QR kodu, masa etiketi ve ekip üyesi',
    'Google yorum sayfasına yönlendirme ve özel geri bildirim formu',
    'Düşük puanda anında e-posta uyarısı ve haftalık özet',
    'Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları',
    'Google profil analizi ve müşteri listesi',
    'Analitik raporlar ve CSV dışa aktarma',
  ],
  featuresEn: [
    'Your businesses stay open',
    'Unlimited rating QR codes, table labels and team members',
    'Links to your Google review page and a private feedback form',
    'Instant e-mail alert for low ratings and a weekly summary',
    'Feedback inbox, e-mail replies and reply templates',
    'Google profile check and customer list',
    'Analytics reports and CSV export',
  ],
} as const;

/** Everything free use keeps, as one phrase to put after a colon ("işletmeleriniz açık kalır; sınırsız …"). */
export function freeUseList(locale: 'tr' | 'en'): string {
  const items = locale === 'en' ? FREE_TIER.featuresEn : FREE_TIER.featuresTr;
  const lower = locale === 'en' ? 'en-US' : 'tr-TR';
  return items
    .map((item) => (item.startsWith('Google') ? item : `${item.charAt(0).toLocaleLowerCase(lower)}${item.slice(1)}`))
    .join('; ');
}

/**
 * Businesses an owner keeps without paying: every one they already have, at
 * least one (a multi-business owner is never locked out). One more needs a
 * package.
 */
export function freeTierCoveredBusinesses(businessCount: number): number {
  const n = Number.isFinite(businessCount) ? Math.floor(businessCount) : 0;
  return Math.max(FREE_TIER.maxBusinesses, n);
}

/** Google replies have a sentence of their own (they depend on Google's access, §5.2). */
type NamedModuleKey = Exclude<PlanModuleKey, 'googleReviews'>;

/** Lapse wording order (the menu first: what owners use most). */
const LAPSE_ORDER: readonly NamedModuleKey[] = [
  'menu',
  'attendance',
  'loyalty',
  'surveys',
  'externalPlatforms',
  'pulseAi',
  'aiAnalytics',
];

const LAPSE_NAMES: Record<NamedModuleKey, { tr: string; en: string }> = {
  menu: { tr: 'menü', en: 'the menu' },
  attendance: { tr: 'mesai takibi', en: 'staff hours' },
  pulseAi: { tr: 'Pulse AI', en: 'Pulse AI' },
  loyalty: { tr: 'sadakat kartı', en: 'the loyalty card' },
  surveys: { tr: 'anketler', en: 'surveys' },
  externalPlatforms: { tr: 'diğer yorum platformları', en: 'other review platforms' },
  aiAnalytics: { tr: 'AI analitik', en: 'AI analytics' },
};

const GOOGLE_REPLIES_LAPSE = {
  tr: ' Google yorumlarına panelden yanıt da kapanır.',
  en: ' Replying to Google reviews from the panel turns off too.',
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
  const closing: readonly string[] = modules?.closing ?? LAPSE_ORDER;
  const googleOnly = !(modules?.kept ?? []).includes('externalPlatforms');
  const list = joinNames(LAPSE_ORDER.filter((k) => closing.includes(k)).map((k) => LAPSE_NAMES[k][locale]), locale);
  const List = `${en ? list.charAt(0).toUpperCase() : list.charAt(0).toLocaleUpperCase('tr-TR')}${list.slice(1)}`;
  const many = businessCount > FREE_TIER.maxBusinesses;
  const google = closing.includes('googleReviews') ? GOOGLE_REPLIES_LAPSE[locale] : '';
  if (en) {
    const head = `If you do not pay, your account is not closed: ${many ? 'all your businesses stay' : 'your business stays'} open on free use${googleOnly ? ' and reviews go to Google only' : ''}.`;
    const off = list ? ` ${List} will turn off until you choose a plan.` : '';
    return `${head}${off}${google}${many ? ' Adding a new business needs a plan.' : ''} Your data is not deleted.`;
  }
  const head = `Ödeme yapmazsanız hesabınız kapanmaz: ${many ? 'tüm işletmeleriniz' : 'işletmeniz'} ücretsiz kullanımda açık kalır${googleOnly ? ", yorumlar yalnız Google'a yönlendirilir" : ''}.`;
  const off = list ? ` ${List} siz paket seçene kadar kapanır.` : '';
  return `${head}${off}${google}${many ? ' Yeni işletme eklemek için paket gerekir.' : ''} Verileriniz silinmez.`;
}
