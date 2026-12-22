/**
 * Extra businesses and the free plan in the owner billing card (CLAUDE.md
 * §15.2). Client-safe helpers (no Prisma) and the TR / EN strings that are
 * not in the shared billing copy.
 *
 * Extra businesses: a plan with an add-on (`PublicPlan.extraBusiness`) can
 * take up to `max` businesses on top of `maxBusinesses`; checkout carries
 * `extra=<n>` (paynkolayCheckoutHref) and the lira amount is the plan plus n × the extra price (a
 * year = 10 months), the same formula as paynkolayCheckoutAmounts.
 *
 * Per-business plans (2026-12): the plan price covers one business and each
 * extra one costs the same, so the card speaks of "N işletme" instead of
 * "+N ek işletme". A contact-sales plan (Franchise) has no card checkout: the
 * picker offers a meeting (FRANCHISE_CONTACT_PATH).
 */
import type { ExtraBusinessOffer, PublicPlan } from '@/lib/subscription-plans';
import { extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import { extrasNeeded } from '@/lib/plan-offer';

type Locale = 'tr' | 'en';
type Cycle = 'monthly' | 'yearly';

export const PLAN_EXTRAS_COPY = {
  tr: {
    /** `googleOnly`: the other review platforms are off (no admin switched them on). */
    freeLead: (googleOnly: boolean) =>
      `Ücretsiz Genel pakette işletmeleriniz açık kalır${googleOnly ? " ve yorumlar yalnız Google'a yönlendirilir" : ''}. Genel bir işletmeyi kapsar; yeni işletme eklemek ücretlidir. Modülleri tek tek eklersiniz; verileriniz silinmez.`,
    freeIncluded: 'Dahil olanlar',
    freeOff: 'Tek tek eklenen modüller',
    freeOffModules: [
      { key: 'menu', label: 'Dijital menü' },
      { key: 'pulseAi', label: 'Pulse AI' },
      { key: 'aiAnalytics', label: 'Yapay zekâ içgörüleri' },
      { key: 'surveys', label: 'Anketler' },
      { key: 'loyalty', label: 'Sadakat kartı' },
      { key: 'externalPlatforms', label: 'Google dışındaki yorum platformları' },
      { key: 'attendance', label: 'Mesai takibi (her modülle dahil)' },
    ] as const,
    /** After a module that is already switched on in a business. */
    freeOn: 'işletmenizde açık',
    freeCaption: 'Eklediğiniz modül tüm işletmelerinizde hemen açılır.',
    chooseCta: 'Modül ekle',
    statusFree: 'Aktif',
    extrasBadge: (n: number) => `+${n} ek işletme`,
    businessesBadge: (n: number) => `${n} işletme`,
    addBusiness: 'İşletme ekle',
    addBusinessHint:
      'İşletme eklemek yeni bir dönem başlatır; bu dönemde kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok bir yıl).',
    pickerExtras: (n: number) => `+${n} ek işletme dahil`,
    pickerBusinesses: (n: number) => `${n} işletme`,
    perBusiness: (price: string) => `işletme başına ${price}/ay`,
    customPrice: 'Size özel fiyat',
    contactLine: 'Şube sayınıza göre görüşmede belirlenir',
    unlimited: 'Sınırsız şube',
    bookMeeting: 'Görüşme planla',
    contactCurrent: (name: string) => `${name}, özel fiyat`,
    contactRenew: 'Yenileme ve değişiklikler için görüşme planla',
    contactRenewHint: 'Paketinizin fiyatı ve süresi görüşmede belirlenir; ödemeyi ekibimiz düzenler.',
    pickerCarry:
      'Dönem sürerken paketi ya da işletme sayısını değiştirirseniz kullanmadığınız günlerin değeri yeni pakete ek gün olarak eklenir (en çok bir yıl).',
  },
  en: {
    freeLead: (googleOnly: boolean) =>
      `On the free General plan your businesses stay open${googleOnly ? ' and reviews go to Google only' : ''}. General includes one business; adding a new one is paid. You add modules one by one; your data is not deleted.`,
    freeIncluded: 'Included',
    freeOff: 'Modules you add one by one',
    freeOffModules: [
      { key: 'menu', label: 'Digital menu' },
      { key: 'pulseAi', label: 'Pulse AI' },
      { key: 'aiAnalytics', label: 'AI insights' },
      { key: 'surveys', label: 'Surveys' },
      { key: 'loyalty', label: 'Loyalty card' },
      { key: 'externalPlatforms', label: 'Review platforms other than Google' },
      { key: 'attendance', label: 'Staff hours (included with any module)' },
    ] as const,
    freeOn: 'on for your business',
    freeCaption: 'A module you add turns on for all your businesses at once.',
    chooseCta: 'Add modules',
    statusFree: 'Active',
    extrasBadge: (n: number) => (n === 1 ? '+1 extra business' : `+${n} extra businesses`),
    businessesBadge: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    addBusiness: 'Add a business',
    addBusinessHint:
      'Adding a business starts a new period; the value of the days you have not used in this one is added to it as extra days (up to one year).',
    pickerExtras: (n: number) => (n === 1 ? '+1 extra business included' : `+${n} extra businesses included`),
    pickerBusinesses: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    perBusiness: (price: string) => `${price}/mo per business`,
    customPrice: 'Custom price',
    contactLine: 'Agreed in a meeting, based on your branches',
    unlimited: 'Unlimited branches',
    bookMeeting: 'Book a meeting',
    contactCurrent: (name: string) => `${name}, custom price`,
    contactRenew: 'Book a meeting to renew or change it',
    contactRenewHint: 'Your plan price and period are agreed in a meeting; our team arranges the payment.',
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
  plan: Pick<PublicPlan, 'paymentProvider' | 'checkout' | 'extraBusiness' | 'freeBase'>,
  cycle: Cycle,
  extras: number,
): number | null {
  if (plan.paymentProvider !== 'paynkolay' || !plan.checkout) return null;
  const amount = cycle === 'yearly' ? plan.checkout.yearlyTry : plan.checkout.monthlyTry;
  // Genel (free base) has 0 of its own: the extras and add-ons make the payment (0 = nothing to pay).
  if (amount == null || amount < 0 || (amount === 0 && !plan.freeBase)) return null;
  if (extras <= 0) return amount;
  const unit = plan.extraBusiness?.tryMonthly;
  if (unit == null || extras > (plan.extraBusiness?.max ?? 0)) return null;
  return amount + extras * (cycle === 'yearly' ? extraBusinessYearlyPrice(unit) : unit);
}

/**
 * Per-business plan in the picker / billing card: one business in the plan
 * price and each further business at the same lira price.
 */
export function isPerBusinessOffer(
  plan: { maxBusinesses?: number | null; extraBusiness?: ExtraBusinessOffer | null; contactSales?: boolean },
  monthlyTry: number | null | undefined,
): boolean {
  if (plan.contactSales || plan.maxBusinesses !== 1) return false;
  const unit = plan.extraBusiness?.tryMonthly;
  return unit != null && unit > 0 && monthlyTry != null && unit === monthlyTry;
}

/** True when the plan the owner pays for can take one more extra business by card. */
export function canAddExtraBusiness(offer: ExtraBusinessOffer | null | undefined, current: number): boolean {
  return !!offer && offer.tryMonthly != null && offer.tryMonthly > 0 && current < offer.max;
}
