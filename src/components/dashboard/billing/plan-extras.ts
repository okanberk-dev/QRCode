/**
 * Free use and extra businesses in the owner billing card (CLAUDE.md §15.2):
 * the TR / EN strings that are not in the shared billing copy. Client-safe
 * (no Prisma).
 */
import type { ExtraBusinessOffer } from '@/lib/subscription-plans';

type Locale = 'tr' | 'en';

export const PLAN_EXTRAS_COPY = {
  tr: {
    /** `googleOnly`: the other review platforms are off (no admin switched them on). */
    freeLead: (googleOnly: boolean) =>
      `${googleOnly ? "Yorumlar yalnız Google'a yönlendirilir. " : ''}Yeni işletme eklemek ve modülleri açmak için bir paket gerekir. Verileriniz silinmez.`,
    freeIncluded: 'Ücretsiz kullanımda olanlar',
    freeCaption: 'Seçtiğiniz paket, ödemeden hemen sonra bütün işletmelerinizde açılır.',
    statusFree: 'Aktif',
    extrasBadge: (n: number) => `+${n} ek işletme`,
    businessesBadge: (n: number) => `${n} işletme`,
    addBusiness: 'İşletme ekle',
    addBusinessHint:
      'İşletme eklemek yeni bir dönem başlatır; bu dönemde kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok bir yıl).',
    contactCurrent: 'Özel fiyat',
    contactRenew: 'Yenileme ve değişiklikler için görüşme planla',
    writeToUs: 'Değiştirmek için bize yazın',
    billedByUsHint: 'Paketinizi ve ödemenizi ekibimiz düzenliyor.',
    contactRenewHint: 'Paketinizin fiyatı ve süresi görüşmede belirlenir; ödemeyi ekibimiz düzenler.',
  },
  en: {
    freeLead: (googleOnly: boolean) =>
      `${googleOnly ? 'Reviews go to Google only. ' : ''}Adding a business and turning modules on needs a plan. Your data is not deleted.`,
    freeIncluded: 'What free use includes',
    freeCaption: 'The plan you choose turns on for all your businesses right after the payment.',
    statusFree: 'Active',
    extrasBadge: (n: number) => (n === 1 ? '+1 extra business' : `+${n} extra businesses`),
    businessesBadge: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    addBusiness: 'Add a business',
    addBusinessHint:
      'Adding a business starts a new period; the value of the days you have not used in this one is added to it as extra days (up to one year).',
    contactCurrent: 'Custom price',
    contactRenew: 'Book a meeting to renew or change it',
    writeToUs: 'Write to us to change it',
    billedByUsHint: 'Our team arranges your plan and payment.',
    contactRenewHint: 'Your plan price and period are agreed in a meeting; our team arranges the payment.',
  },
} as const;

export function planExtrasCopy(locale: Locale) {
  return PLAN_EXTRAS_COPY[locale];
}

/** True when the plan the owner pays for can take one more extra business by card. */
export function canAddExtraBusiness(offer: ExtraBusinessOffer | null | undefined, current: number): boolean {
  return !!offer && offer.tryMonthly != null && offer.tryMonthly > 0 && current < offer.max;
}
