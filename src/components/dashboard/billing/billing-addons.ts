/**
 * Add-on modules in the owner billing card (CLAUDE.md §15.2). Client-safe
 * helpers (no Prisma) and the TR / EN strings that are not in the shared
 * billing copy.
 *
 * Single modules are no longer sold. `/api/billing/summary` returns `addons`:
 * the modules an earlier buyer still pays for (`active`) and a checkout that
 * extends the plan without one of them (`removeHrefs`), a new card payment;
 * the running period's unused days carry over (planChangeCreditDays).
 */
import { parseAddonModulesParam } from '@/lib/module-addons';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

type Locale = 'tr' | 'en';

export interface SummaryAddons {
  active: PlanModuleKey[];
  removeHrefs: Partial<Record<PlanModuleKey, string>>;
}

export const EMPTY_ADDONS: SummaryAddons = { active: [], removeHrefs: {} };

/** Sanitises the summary's `addons` block (an older server sends none). */
export function readSummaryAddons(value: unknown): SummaryAddons {
  if (!value || typeof value !== 'object') return EMPTY_ADDONS;
  const v = value as Record<string, unknown>;
  const active = parseAddonModulesParam(Array.isArray(v.active) ? v.active : []);
  const removeHrefs: SummaryAddons['removeHrefs'] = {};
  if (v.removeHrefs && typeof v.removeHrefs === 'object') {
    for (const [key, href] of Object.entries(v.removeHrefs as Record<string, unknown>)) {
      const [k] = parseAddonModulesParam(key);
      if (k && active.includes(k) && typeof href === 'string' && href.startsWith('/')) removeHrefs[k] = href;
    }
  }
  return { active, removeHrefs };
}

export const BILLING_ADDONS_COPY = {
  tr: {
    title: 'Ek modüller',
    lead: 'Bu modülleri paketinize tek tek eklemiştiniz. Süreyi uzattıkça aynı fiyatla kullanmaya devam edersiniz.',
    activeBadge: 'Açık',
    remove: 'Bu modül olmadan uzat',
    carry:
      'Modül çıkarmak yeni bir ödeme dönemi başlatır: paket, ek işletmeler ve kalan modüller birlikte ödenir. Bu dönemde kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok bir yıl).',
    heroLine: (names: string) => `Ek modüller: ${names}`,
  },
  en: {
    title: 'Add-on modules',
    lead: 'You added these modules to your plan one by one. They stay at the same price for as long as you extend it.',
    activeBadge: 'On',
    remove: 'Extend without this module',
    carry:
      'Removing a module starts a new payment period: the plan, extra businesses and remaining modules are paid together. The value of the days you have not used in this period is added to the new one as extra days (up to one year).',
    heroLine: (names: string) => `Add-ons: ${names}`,
  },
} as const;

export function billingAddonsCopy(locale: Locale) {
  return BILLING_ADDONS_COPY[locale];
}
