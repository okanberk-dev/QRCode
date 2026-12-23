/**
 * Owner-facing names and one plain sentence per plan module (client-safe, no
 * Prisma). Used where modules are sold one by one (CLAUDE.md §5.2, §15.2):
 * the pricing page add-on table, the panel billing card and the admin add-on
 * prices. Prices come from src/lib/module-addons.ts, never from here.
 */
import { PLAN_MODULES, type PlanModuleKey } from '@/lib/plan-modules-catalog';

type Locale = 'tr' | 'en';

export const MODULE_ADDON_COPY: Record<PlanModuleKey, { name: Record<Locale, string>; body: Record<Locale, string> }> = {
  pulseAi: {
    name: { tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
    body: {
      tr: 'İstediğinizde geri bildirimlere yapay zekâyla yanıt taslağı hazırlar; siz onaylamadan hiçbir şey gönderilmez.',
      en: 'Drafts replies to feedback with AI when you ask; nothing is sent without your approval.',
    },
  },
  aiAnalytics: {
    name: { tr: 'AI analitik', en: 'AI analytics' },
    body: {
      tr: 'Yorumlardaki tekrar eden konuları, haftalık içgörüyü ve Google işletme profiliniz için yapay zekâ analizini açar.',
      en: 'Turns on AI review topics, a weekly insight and the AI check of your Google Business Profile.',
    },
  },
  loyalty: {
    name: { tr: 'Dijital sadakat kartı', en: 'Digital loyalty card' },
    body: {
      tr: 'Müşterileriniz telefonlarında damga ya da puan toplar; kasada kartı okutursunuz.',
      en: 'Customers collect stamps or points on their phone; staff scan the card at the counter.',
    },
  },
  surveys: {
    name: { tr: 'Müşteri anketleri', en: 'Customer surveys' },
    body: {
      tr: 'Hazır şablonlarla anket hazırlarsınız; yanıtları ve sonuçları panelde görürsünüz.',
      en: 'Build surveys from ready templates and see the answers and results in the panel.',
    },
  },
  menu: {
    name: { tr: 'Dijital QR menü', en: 'Digital QR menu' },
    body: {
      tr: 'Menünüzü fotoğrafından kurar, hazır tasarımla yayınlarsınız; değişiklik kaydettiğiniz anda menüde görünür.',
      en: 'Set up your menu from a photo and publish it on a ready-made design; changes show on the menu as soon as you save.',
    },
  },
  externalPlatforms: {
    name: { tr: 'Google dışı yorum platformları', en: 'Review platforms other than Google' },
    body: {
      tr: 'Müşterilerinizi Google dışında Yemeksepeti, Tripadvisor ya da Booking.com gibi platformlardaki yorum sayfanıza da yönlendirirsiniz.',
      en: 'Send customers to your review page on platforms other than Google, such as Tripadvisor or Booking.com.',
    },
  },
  attendance: {
    name: { tr: 'Mesai takibi', en: 'Staff hours' },
    body: {
      tr: 'Personel kapıdaki QR kodu okutarak girer ve çıkar; geç kalanlar ve çalışma süreleri haftalık raporda görünür.',
      en: 'Staff scan the QR code at the door on the way in and out; late arrivals and hours worked are in the weekly report.',
    },
  },
  googleReviews: {
    name: { tr: 'Google yorumlarına yanıt', en: 'Replying to Google reviews' },
    body: {
      tr: 'Google yorumlarına panelden yanıt verirsiniz (Google erişimi açıldığında).',
      en: 'Reply to Google reviews from the panel (once Google opens access).',
    },
  },
};

/** Owner-facing module name; unknown keys fall back to the admin catalogue name or the key. */
export function moduleName(key: string, locale: Locale): string {
  const copy = MODULE_ADDON_COPY[key as PlanModuleKey];
  if (copy) return copy.name[locale];
  return PLAN_MODULES.find((m) => m.key === key)?.[locale] ?? key;
}

/** One plain sentence of what the module does ('' for unknown keys). */
export function moduleBody(key: string, locale: Locale): string {
  return MODULE_ADDON_COPY[key as PlanModuleKey]?.body[locale] ?? '';
}
