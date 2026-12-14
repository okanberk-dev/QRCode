/**
 * Add-on modules in the owner billing card (CLAUDE.md §5.2, §15.2).
 * Client-safe helpers (no Prisma) and the TR / EN strings that are not in the
 * shared billing copy.
 *
 * `/api/billing/summary` returns `addons`: the modules the owner pays for on
 * top of the package (`active`), the ones they can buy now with a checkout
 * link each (`offers`, owner with an active card-paid package only) and a
 * checkout that drops one active add-on (`removeHrefs`). Every add or remove
 * is a new card payment for package + extras + modules; the running period's
 * unused days carry over (planChangeCreditDays).
 */
import { parseAddonModulesParam } from '@/lib/module-addons';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

type Locale = 'tr' | 'en';

export interface SummaryAddonOffer {
  key: PlanModuleKey;
  monthlyTry: number;
  yearlyTry: number;
  href: string;
}

export interface SummaryAddons {
  active: PlanModuleKey[];
  offers: SummaryAddonOffer[];
  removeHrefs: Partial<Record<PlanModuleKey, string>>;
  /**
   * TL prices by module, for the active add-ons too (offers only price the
   * ones not bought yet). Optional: without it a picker button that keeps an
   * active add-on shows no price and says the payment page shows the total.
   */
  prices: Partial<Record<PlanModuleKey, { monthlyTry: number; yearlyTry: number }>>;
}

export const EMPTY_ADDONS: SummaryAddons = { active: [], offers: [], removeHrefs: {}, prices: {} };

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** Sanitises the summary's `addons` block (an older server sends none). */
export function readSummaryAddons(value: unknown): SummaryAddons {
  if (!value || typeof value !== 'object') return EMPTY_ADDONS;
  const v = value as Record<string, unknown>;
  const active = parseAddonModulesParam(Array.isArray(v.active) ? v.active : []);
  const offers = (Array.isArray(v.offers) ? v.offers : []).flatMap((o): SummaryAddonOffer[] => {
    if (!o || typeof o !== 'object') return [];
    const r = o as Record<string, unknown>;
    const [key] = parseAddonModulesParam(typeof r.key === 'string' ? r.key : '');
    const monthlyTry = positive(r.monthlyTry);
    if (!key || monthlyTry == null || typeof r.href !== 'string' || !r.href.startsWith('/')) return [];
    return [{ key, monthlyTry, yearlyTry: positive(r.yearlyTry) ?? monthlyTry * 10, href: r.href }];
  });
  const removeHrefs: SummaryAddons['removeHrefs'] = {};
  if (v.removeHrefs && typeof v.removeHrefs === 'object') {
    for (const [key, href] of Object.entries(v.removeHrefs as Record<string, unknown>)) {
      const [k] = parseAddonModulesParam(key);
      if (k && active.includes(k) && typeof href === 'string' && href.startsWith('/')) removeHrefs[k] = href;
    }
  }
  const prices: SummaryAddons['prices'] = {};
  const priced = [...(Array.isArray(v.prices) ? v.prices : []), ...offers];
  for (const p of priced) {
    if (!p || typeof p !== 'object') continue;
    const r = p as Record<string, unknown>;
    const [k] = parseAddonModulesParam(typeof r.key === 'string' ? r.key : '');
    const monthlyTry = positive(r.monthlyTry);
    if (!k || monthlyTry == null || prices[k]) continue;
    prices[k] = { monthlyTry, yearlyTry: positive(r.yearlyTry) ?? monthlyTry * 10 };
  }
  return { active, offers: offers.filter((o) => !active.includes(o.key)), removeHrefs, prices };
}

/**
 * TL amount the carried add-ons add to one period, or null when a carried
 * add-on has no known price (the button then shows no amount).
 */
export function carriedAddonsTry(
  carried: readonly PlanModuleKey[],
  prices: SummaryAddons['prices'],
  cycle: 'monthly' | 'yearly',
): number | null {
  let sum = 0;
  for (const key of carried) {
    const price = prices[key];
    if (!price) return null;
    sum += cycle === 'yearly' ? price.yearlyTry : price.monthlyTry;
  }
  return sum;
}

/**
 * Add-ons a plan in the picker keeps: the active ones the plan does not
 * include. Only card-paid plans that manage modules can carry add-ons; the
 * checkout drops any that are no longer for sale.
 */
export function carriedAddons(
  plan: { moduleKeys: readonly string[]; paymentProvider: string | null; modulesManaged?: boolean },
  active: readonly PlanModuleKey[],
): PlanModuleKey[] {
  // Genel manages modules with none included: every add-on is carried.
  if (plan.paymentProvider !== 'paynkolay' || (plan.moduleKeys.length === 0 && plan.modulesManaged !== true)) return [];
  return active.filter((k) => !plan.moduleKeys.includes(k));
}

export const BILLING_ADDONS_COPY = {
  tr: {
    title: 'Ek modüller',
    lead: 'Paketinizde olmayan modülleri aylık ücretle hesabınıza ekleyebilirsiniz; eklediğiniz modül tüm işletmelerinizde açılır.',
    activeTitle: 'Hesabınızdaki ek modüller',
    activeBadge: 'Açık',
    offersTitle: 'Modül ekleyin',
    add: 'Ekle',
    addAria: (name: string, price: string) => `${name} modülünü ekleyin, ${price}`,
    remove: 'Bu modül olmadan uzat',
    perMonth: '/ay',
    perYear: '/yıl',
    carry:
      'Modül eklemek ya da çıkarmak yeni bir ödeme dönemi başlatır: paket, ek işletmeler ve modüller birlikte ödenir. Bu dönemde kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok bir yıl).',
    teamNote: 'Modül eklemeyi hesap sahibi yapar.',
    heroLine: (names: string) => `Ek modüller: ${names}`,
    pickerKept: (names: string) => `Ek modülleriniz ödemeye eklenir: ${names}.`,
    pickerKeptUnknown: (names: string) =>
      `Ek modülleriniz ödemeye eklenir: ${names}. Toplam tutarı ödeme sayfasında görürsünüz.`,
    continue: 'Devam et',
    extend: 'Süreyi uzat',
  },
  en: {
    title: 'Add-on modules',
    lead: 'Add modules your plan does not include for a monthly price; a module you add turns on for all your businesses.',
    activeTitle: 'Add-ons on your account',
    activeBadge: 'On',
    offersTitle: 'Add a module',
    add: 'Add',
    addAria: (name: string, price: string) => `Add ${name}, ${price}`,
    remove: 'Extend without this module',
    perMonth: '/mo',
    perYear: '/yr',
    carry:
      'Adding or removing a module starts a new payment period: the plan, extra businesses and modules are paid together. The value of the days you have not used in this period is added to the new one as extra days (up to one year).',
    teamNote: 'Only the account owner can add modules.',
    heroLine: (names: string) => `Add-ons: ${names}`,
    pickerKept: (names: string) => `Your add-on modules are added to the payment: ${names}.`,
    pickerKeptUnknown: (names: string) =>
      `Your add-on modules are added to the payment: ${names}. You see the total on the payment page.`,
    continue: 'Continue',
    extend: 'Extend',
  },
} as const;

export function billingAddonsCopy(locale: Locale) {
  return BILLING_ADDONS_COPY[locale];
}
