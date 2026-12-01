/**
 * Extra businesses and the free plan in the owner billing card (CLAUDE.md
 * §15.2). Client-safe helpers (no Prisma) and the TR / EN strings that are
 * not in the shared billing copy.
 *
 * Extra businesses: a plan with an add-on (`PublicPlan.extraBusiness`) can
 * take up to `max` businesses on top of `maxBusinesses`; checkout carries
 * `&extra=<n>` and the lira amount is the plan plus n × the extra price (a
 * year = 10 months), the same formula as paynkolayCheckoutAmounts.
 */
import type { ExtraBusinessOffer, PublicPlan } from '@/lib/subscription-plans';
import { extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import { extrasNeeded } from '@/lib/plan-offer';

type Locale = 'tr' | 'en';
type Cycle = 'monthly' | 'yearly';

export const PLAN_EXTRAS_COPY = {
  tr: {
    freeLead: 'Ücretsiz paket tek işletmeyi ve yalnız Google yönlendirmesini kapsar. Verileriniz silinmez.',
    freeIncluded: 'Dahil olanlar',
    freeOff: 'Kapalı olanlar',
    freeOffItems: [
      'Dijital menü',
      'Pulse AI',
      'Yapay zekâ içgörüleri',
      'Anketler',
      'Sadakat kartı',
      'Google dışındaki yorum platformları',
    ],
    freeCaption: 'Bir paket seçtiğinizde paketin içerdiği özellikler yeniden açılır.',
    chooseCta: 'Paket seç',
    statusFree: 'Aktif',
    extrasBadge: (n: number) => `+${n} ek işletme`,
    addBusiness: 'Ek işletme ekle',
    addBusinessHint:
      'Ek işletmeyle yeni bir dönem başlar; bu dönemde kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok bir yıl).',
    pickerExtras: (n: number) => `+${n} ek işletme dahil`,
    pickerCarry:
      'Dönem sürerken paketi ya da işletme sayısını değiştirirseniz kullanmadığınız günlerin değeri yeni pakete ek gün olarak eklenir (en çok bir yıl).',
  },
  en: {
    freeLead: 'The free plan covers one business and links to Google only. Your data is not deleted.',
    freeIncluded: 'Included',
    freeOff: 'Turned off',
    freeOffItems: [
      'Digital menu',
      'Pulse AI',
      'AI insights',
      'Surveys',
      'Loyalty card',
      'Review platforms other than Google',
    ],
    freeCaption: 'When you choose a plan, the features it includes switch back on.',
    chooseCta: 'Choose a plan',
    statusFree: 'Active',
    extrasBadge: (n: number) => (n === 1 ? '+1 extra business' : `+${n} extra businesses`),
    addBusiness: 'Add a business',
    addBusinessHint:
      'Adding a business starts a new period; the value of the days you have not used in this one is added to it as extra days (up to one year).',
    pickerExtras: (n: number) => (n === 1 ? '+1 extra business included' : `+${n} extra businesses included`),
    pickerCarry:
      'If you change plan or the number of businesses during a period, the value of the days you have not used is added to the new plan as extra days (up to one year).',
  },
} as const;

export function planExtrasCopy(locale: Locale) {
  return PLAN_EXTRAS_COPY[locale];
}

/**
 * Extra businesses a plan in the picker is offered with: what the owner's
 * business count needs, and for the plan they already pay for at least the
 * extras they have (a renewal never drops a paid extra by itself). Null when
 * the plan cannot cover the businesses even with every extra.
 */
export function pickerExtras(
  plan: PublicPlan,
  businessCount: number | null,
  current: { planId: string | null; extras: number } | null,
): number | null {
  const needed = businessCount == null ? 0 : extrasNeeded(plan, businessCount);
  if (needed == null) return null;
  const max = plan.extraBusiness?.max ?? 0;
  const kept = current && current.planId === plan.id ? Math.min(current.extras, max) : 0;
  return Math.max(needed, kept);
}

/**
 * Lira amount of a plan with `extras` extra businesses for one period, or null
 * when the plan has no card checkout or the extras have no lira price (the
 * checkout route refuses those).
 */
export function checkoutTryWithExtras(
  plan: Pick<PublicPlan, 'paymentProvider' | 'checkout' | 'extraBusiness'>,
  cycle: Cycle,
  extras: number,
): number | null {
  if (plan.paymentProvider !== 'paynkolay' || !plan.checkout) return null;
  const amount = cycle === 'yearly' ? plan.checkout.yearlyTry : plan.checkout.monthlyTry;
  if (amount == null || amount <= 0) return null;
  if (extras <= 0) return amount;
  const unit = plan.extraBusiness?.tryMonthly;
  if (unit == null || extras > (plan.extraBusiness?.max ?? 0)) return null;
  return amount + extras * (cycle === 'yearly' ? extraBusinessYearlyPrice(unit) : unit);
}

/** True when the plan the owner pays for can take one more extra business by card. */
export function canAddExtraBusiness(offer: ExtraBusinessOffer | null | undefined, current: number): boolean {
  return !!offer && offer.tryMonthly != null && offer.tryMonthly > 0 && current < offer.max;
}

/** `&extra=<n>` for a checkout link (empty for 0). */
export function extraParam(extras: number | null | undefined): string {
  return extras != null && extras > 0 ? `&extra=${extras}` : '';
}
