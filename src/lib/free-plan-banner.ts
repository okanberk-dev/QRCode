import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Text of the free-use banner at the top of the owner panel
 * (src/components/dashboard/TrialBanner.tsx, CLAUDE.md §15.2). On free use
 * there is no package, add-on or trial, so a module is on exactly when its switch is
 * on in one of the owner's active businesses (the Modüller page shows it as
 * "Kullanılıyor"). The banner never offers such a module.
 * Pure (tests/free-plan-banner.test.ts).
 */

type Locale = 'tr' | 'en';

/** Banner order. Google replies are left out: they depend on Google's access (§5.2). */
const ORDER: readonly Exclude<PlanModuleKey, 'googleReviews'>[] = [
  'menu',
  'attendance',
  'pulseAi',
  'loyalty',
  'externalPlatforms',
  'surveys',
  'aiAnalytics',
];

/** Turkish names in the accusative ("… açabilirsiniz"); English with their article. */
const NAMES: Record<(typeof ORDER)[number], { tr: string; en: string }> = {
  menu: { tr: 'menüyü', en: 'the menu' },
  attendance: { tr: 'mesai takibini', en: 'staff hours' },
  pulseAi: { tr: "Pulse AI'ı", en: 'Pulse AI' },
  loyalty: { tr: 'sadakat kartını', en: 'the loyalty card' },
  externalPlatforms: { tr: 'Google dışı platformları', en: 'other platforms' },
  surveys: { tr: 'anketleri', en: 'surveys' },
  aiAnalytics: { tr: 'AI analitiği', en: 'AI analytics' },
};

/** At most this many names; past it the rest become "diğer modülleri" / "other modules". */
const MAX_NAMES = 4;

export interface FreePlanBannerCopy {
  lead: string;
  /** Null when every module is already on. */
  detail: string | null;
  cta: string;
}

function join(items: readonly string[], locale: Locale): string {
  if (items.length <= 1) return items[0] ?? '';
  const and = locale === 'tr' ? 've' : 'and';
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;
}

function capitalize(text: string, locale: Locale): string {
  if (!text) return text;
  return `${locale === 'tr' ? text.charAt(0).toLocaleUpperCase('tr-TR') : text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/**
 * `on`: the modules switched on in the owner's active businesses. Null when
 * unknown: the banner then names no module.
 */
export function freePlanBannerCopy(on: readonly PlanModuleKey[] | null | undefined, locale: Locale): FreePlanBannerCopy {
  const isTr = locale === 'tr';
  const lead = isTr ? 'Hesabınız ücretsiz kullanımda.' : 'Your account is on free use.';
  const cta = isTr ? 'Paketleri gör' : 'See plans';
  if (!on) {
    return { lead, detail: isTr ? 'Diğer modülleri bir paketle açabilirsiniz.' : 'A plan opens the other modules.', cta };
  }

  const names = ORDER.filter((key) => !on.includes(key)).map((key) => NAMES[key][locale]);
  if (names.length === 0) return { lead, detail: null, cta };
  const shown =
    names.length > MAX_NAMES
      ? [...names.slice(0, MAX_NAMES - 1), isTr ? 'diğer modülleri' : 'other modules']
      : names;
  const list = join(shown, locale);
  const detail = isTr ? `${capitalize(list, locale)} bir paketle açabilirsiniz.` : `A plan opens ${list}.`;
  return { lead, detail, cta };
}
