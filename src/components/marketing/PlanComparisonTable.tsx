import { Check, Minus } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import { businessCountLabel } from '@/lib/plan-catalog';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';
import SectionHeader from '@/components/marketing/commercial/SectionHeader';
import { CONTAINER, SECTION_Y } from '@/components/marketing/commercial/styles';

/**
 * Plan comparison on /pricing (server component). Every cell comes from the
 * plan data: the business row from `maxBusinesses`, the module rows from
 * `moduleKeys` (the same list src/lib/plan-modules.ts switches on for the
 * owner's businesses), so the table cannot promise what a plan does not
 * switch on. Rendered only when every plan manages its modules
 * (`moduleKeys` is empty otherwise, see toPublicPlan).
 *
 * The core rows are in every plan today (src/lib/plan-catalog.ts CORE_*);
 * the platform row follows the `externalPlatforms` module, which every
 * catalog plan includes.
 */

type Locale = 'tr' | 'en';

interface Row {
  key: string;
  label: string;
  has: (p: PublicPlan) => boolean;
}

const COPY = {
  tr: {
    eyebrow: 'Karşılaştırma',
    title: 'Paketleri yan yana karşılaştırın',
    lead: 'Çekirdek özellikler her pakette vardır; paketler işletme sayısı ve açtıkları modüllerle ayrılır.',
    caption: 'Paket karşılaştırması: işletme sayısı ve her paketteki özellikler',
    feature: 'Özellik',
    businesses: 'İşletme sayısı',
    noLimit: 'Sınırsız',
    yes: 'Var',
    no: 'Yok',
    core: 'Her pakette',
    modules: 'Modüller',
    scroll: 'Tabloyu yana kaydırabilirsiniz.',
  },
  en: {
    eyebrow: 'Comparison',
    title: 'Compare the plans side by side',
    lead: 'The core features are in every plan; plans differ by how many businesses they cover and which modules they switch on.',
    caption: 'Plan comparison: number of businesses and the features in each plan',
    feature: 'Feature',
    businesses: 'Businesses',
    noLimit: 'No limit',
    yes: 'Included',
    no: 'Not included',
    core: 'In every plan',
    modules: 'Modules',
    scroll: 'You can scroll the table sideways.',
  },
} as const;

const always = () => true;

function coreRows(locale: Locale): Row[] {
  const tr = locale === 'tr';
  return [
    {
      key: 'platforms',
      label: tr
        ? `QR kod ve ${REVIEW_PLATFORM_COUNT} yorum platformuna yönlendirme, bağlantılar her gün kontrol edilir`
        : `QR codes and links to ${REVIEW_PLATFORM_COUNT} review platforms, checked every day`,
      has: (p) => p.moduleKeys.includes('externalPlatforms'),
    },
    {
      key: 'inbox',
      label: tr
        ? 'Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları'
        : 'Feedback inbox, e-mail replies and reply templates',
      has: always,
    },
    {
      key: 'alerts',
      label: tr ? 'Düşük puan uyarısı ve haftalık özet e-postası' : 'Low-rating alert and weekly summary e-mail',
      has: always,
    },
    { key: 'google-profile', label: tr ? 'Google profil analizi' : 'Google profile check', has: always },
    { key: 'customers', label: tr ? 'Müşteri listesi' : 'Customer list', has: always },
    {
      key: 'analytics',
      label: tr ? 'Analitik raporlar ve CSV dışa aktarma' : 'Analytics reports and CSV export',
      has: always,
    },
    { key: 'team', label: tr ? 'Sınırsız ekip üyesi' : 'Unlimited team members', has: always },
  ];
}

/** Clearer labels than the admin catalogue names; others fall back to PLAN_MODULES. */
const MODULE_LABELS: Record<string, { tr: string; en: string }> = {
  menu: { tr: 'Dijital QR menü (12 stil) ve menü analitiği', en: 'Digital QR menu (12 styles) and menu analytics' },
  pulseAi: { tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
  aiAnalytics: {
    tr: 'Yapay zekâyla yorum temaları ve haftalık içgörü',
    en: 'AI review themes and a weekly insight',
  },
  loyalty: { tr: 'Dijital sadakat kartı', en: 'Digital loyalty card' },
  surveys: { tr: 'Müşteri anketleri', en: 'Customer surveys' },
  googleReviews: {
    tr: 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
    en: 'Reply to Google reviews from the panel (once Google opens access)',
  },
};

/** Reading order: what every plan has first, the top tier's module last. */
const MODULE_ORDER = ['menu', 'pulseAi', 'aiAnalytics', 'loyalty', 'surveys', 'googleReviews'];

function moduleRows(locale: Locale): Row[] {
  const modules = PLAN_MODULES.filter((m) => m.key !== 'externalPlatforms');
  const rank = (key: string) => {
    const i = MODULE_ORDER.indexOf(key);
    return i === -1 ? MODULE_ORDER.length : i;
  };
  const rows: Row[] = [...modules]
    .sort((a, b) => rank(a.key) - rank(b.key))
    .map((m) => ({
      key: m.key,
      label: MODULE_LABELS[m.key]?.[locale] ?? m[locale],
      has: (p: PublicPlan) => p.moduleKeys.includes(m.key),
    }));
  rows.push({
    key: 'priority-support',
    label: locale === 'tr' ? 'Öncelikli destek' : 'Priority support',
    has: (p: PublicPlan) => p.features.some((f) => /öncelikli destek|priority support/i.test(f)),
  });
  return rows;
}

function Cell({ on, featured, copy }: { on: boolean; featured: boolean; copy: (typeof COPY)[Locale] }) {
  return (
    <td className={`px-4 py-3.5 text-center align-middle ${featured ? 'bg-[#F4FBDC]' : ''}`}>
      {on ? (
        <span
          aria-hidden="true"
          className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#C6F24E] text-[#0A0A0A]"
        >
          <Check size={14} strokeWidth={2.75} />
        </span>
      ) : (
        <Minus aria-hidden="true" size={16} className="inline text-[#A3A3A3]" />
      )}
      <span className="sr-only">{on ? copy.yes : copy.no}</span>
    </td>
  );
}

export default function PlanComparisonTable({ locale, plans }: { locale: Locale; plans: PublicPlan[] }) {
  if (plans.length === 0 || !plans.every((p) => p.moduleKeys.length > 0)) return null;
  const copy = COPY[locale];
  const groups = [
    { key: 'core', title: copy.core, rows: coreRows(locale) },
    { key: 'modules', title: copy.modules, rows: moduleRows(locale) },
  ];
  const colSpan = plans.length + 1;

  return (
    <section aria-labelledby="pricing-compare-title" className={`border-t border-[#EDEDED] ${SECTION_Y}`}>
      <div className={CONTAINER}>
        <SectionHeader id="pricing-compare-title" eyebrow={copy.eyebrow} title={copy.title} lead={copy.lead} />
        <p className="mt-6 text-[13px] text-[#737373] md:hidden">{copy.scroll}</p>
        <div
          className="mt-4 overflow-x-auto rounded-[var(--rt-r-lg)] border border-[#EDEDED] md:mt-10"
          role="region"
          aria-labelledby="pricing-compare-title"
          tabIndex={0}
        >
          <table className="w-full min-w-[640px] border-collapse text-left text-[15px] leading-[1.5] text-[#0A0A0A]">
            <caption className="sr-only">{copy.caption}</caption>
            <thead>
              <tr className="border-b border-[#EDEDED] bg-[#FAFAFA]">
                <th scope="col" className="w-[44%] px-4 py-4 text-[14px] font-medium text-[#525252] sm:px-6">
                  {copy.feature}
                </th>
                {plans.map((p) => (
                  <th
                    key={p.id}
                    scope="col"
                    className={`px-4 py-4 text-center text-[16px] font-semibold ${p.isFeatured ? 'bg-[#EAF9B8]' : ''}`}
                  >
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[#EDEDED]">
                <th scope="row" className="px-4 py-3.5 font-normal sm:px-6">
                  {copy.businesses}
                </th>
                {plans.map((p) => (
                  <td
                    key={p.id}
                    className={`px-4 py-3.5 text-center font-semibold ${p.isFeatured ? 'bg-[#F4FBDC]' : ''}`}
                  >
                    {p.maxBusinesses != null ? businessCountLabel(p.maxBusinesses, locale) : copy.noLimit}
                  </td>
                ))}
              </tr>
            </tbody>
            {groups.map((group) => (
              <tbody key={group.key}>
                <tr className="border-b border-[#EDEDED] bg-[#FAFAFA]">
                  <th scope="colgroup" colSpan={colSpan} className="px-4 py-2.5 text-[13px] font-medium text-[#525252] sm:px-6">
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.key} className="border-b border-[#EDEDED] last:border-b-0">
                    <th scope="row" className="px-4 py-3.5 font-normal sm:px-6">
                      {row.label}
                    </th>
                    {plans.map((p) => (
                      <Cell key={p.id} on={row.has(p)} featured={p.isFeatured} copy={copy} />
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      </div>
    </section>
  );
}
