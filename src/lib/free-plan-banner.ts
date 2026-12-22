import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Text of the free-plan (Genel) banner at the top of the owner panel
 * (src/components/dashboard/TrialBanner.tsx, CLAUDE.md §15.2). On Genel there
 * is no package, add-on or trial, so a module is on exactly when its switch is
 * on in one of the owner's active businesses (the Modüller page shows it as
 * "Kullanılıyor"). The banner never offers such a module and only says
 * "reviews go to Google only" while the other platforms are really off.
 * Pure (tests/free-plan-banner.test.ts).
 */

type Locale = 'tr' | 'en';

/**
 * Banner order: what a Genel owner most often adds first. Google replies and
 * staff hours are never sold alone (the latter comes with any of these).
 */
const ORDER: readonly Exclude<PlanModuleKey, 'googleReviews' | 'attendance'>[] = [
  'menu',
  'pulseAi',
  'loyalty',
  'externalPlatforms',
  'surveys',
  'aiAnalytics',
];

/** Turkish names in the accusative ("… ekleyebilirsiniz"); English with their article. */
const NAMES: Record<(typeof ORDER)[number], { tr: string; en: string }> = {
  menu: { tr: 'menüyü', en: 'the menu' },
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
  /** Null when every sellable module is already on. */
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
 * unknown: the banner then says nothing that might be wrong (no "Google only",
 * no module names).
 */
export function freePlanBannerCopy(on: readonly PlanModuleKey[] | null | undefined, locale: Locale): FreePlanBannerCopy {
  const isTr = locale === 'tr';
  const isOn = (key: PlanModuleKey) => on?.includes(key) ?? false;
  const plain = isTr ? 'Ücretsiz Genel paketi kullanıyorsunuz.' : 'You are on the free General plan.';

  if (!on) {
    return {
      lead: plain,
      detail: isTr ? 'Modülleri tek tek ekleyebilirsiniz.' : 'You can add modules one by one.',
      cta: isTr ? 'Modül ekle' : 'Add modules',
    };
  }

  const lead = isOn('externalPlatforms')
    ? plain
    : isTr
      ? "Ücretsiz Genel paketi kullanıyorsunuz: yorumlar yalnız Google'a yönlendirilir."
      : 'You are on the free General plan: reviews go to Google only.';

  const off = ORDER.filter((key) => !isOn(key));
  if (off.length === 0) {
    return { lead, detail: null, cta: isTr ? 'Modüller' : 'Modules' };
  }

  const names = off.map((key) => NAMES[key][locale]);
  const shown =
    names.length > MAX_NAMES
      ? [...names.slice(0, MAX_NAMES - 1), isTr ? 'diğer modülleri' : 'other modules']
      : names;
  const list = join(shown, locale);
  const detail = isTr
    ? `${capitalize(list, locale)} ${off.length > 1 ? 'tek tek ' : ''}ekleyebilirsiniz.`
    : `Add ${list}${off.length > 1 ? ' one by one' : ''}.`;
  return { lead, detail, cta: isTr ? 'Modül ekle' : 'Add modules' };
}
