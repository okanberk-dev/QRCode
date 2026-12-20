import Link from 'next/link';
import { Check, Minus } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { FREE_TIER } from '@/lib/free-tier';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { addonPriceOn, effectiveMonthlyPrice, formatAddonPrice, formatPlanPrice, type AddonPrice } from '@/lib/plan-offer';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';
import SectionHeader from '@/components/marketing/commercial/SectionHeader';
import { CONTAINER, SECTION_Y } from '@/components/marketing/commercial/styles';

/**
 * Plan comparison on /pricing (server component). Every cell comes from the
 * plan data: the price row from the plan price (per business when every
 * further business costs the plan price, CLAUDE.md §15.2), the business row
 * from `maxBusinesses` + `extraBusiness.max`, the module rows from `moduleKeys` (the same list
 * src/lib/plan-modules.ts switches on for the owner's businesses), so the
 * table cannot promise what a plan does not switch on. Rendered only when
 * every plan manages its modules (`moduleKeys` is empty otherwise, see
 * toPublicPlan).
 *
 * The core rows are in every plan today (src/lib/plan-catalog.ts CORE_*);
 * the platform row follows the `externalPlatforms` module, which every
 * catalog plan includes.
 *
 * A contact-sales plan (Franchise) shows "Size özel fiyat" with a link to the
 * meeting form instead of a price, and no business limit.
 *
 * `showFree` adds a first column for the free plan (src/lib/free-tier.ts,
 * CLAUDE.md §15.2): one business, the core rows, links to Google only and
 * no modules.
 *
 * `addonRows` (getModuleAddonRows): a module a package lacks but can buy as a
 * monthly add-on shows "Eklenebilir · ₺249/ay" instead of a dash (CLAUDE.md
 * §5.2, §15.2). The free plan cannot buy add-ons.
 */

type Locale = 'tr' | 'en';

interface Row {
  key: string;
  label: string;
  has: (p: PublicPlan) => boolean;
  /** Free plan cell: true / false, or a short text when it is partly included. */
  free: boolean | string;
  /** Add-on price of the module on this plan when the plan lacks it; null = not sold. */
  addon?: (p: PublicPlan) => AddonPrice | null;
}

const COPY = {
  tr: {
    eyebrow: 'Karşılaştırma',
    title: 'Ne ücretsiz, ne modül?',
    lead: 'Çekirdek özellikler ücretsiz Genel pakette vardır; diğer her şey tek tek eklenen bir modüldür.',
    leadContact: (name: string) => ` ${name} paketinin fiyatı görüşmede şube sayınıza göre belirlenir.`,
    caption: 'Paket karşılaştırması: işletme sayısı ve her paketteki özellikler',
    feature: 'Özellik',
    price: 'Aylık fiyat',
    perBusiness: (price: string) => `İşletme başına ${price}/ay`,
    planPrice: (price: string) => `${price}/ay`,
    customPrice: 'Size özel fiyat',
    bookMeeting: 'Görüşme planlayın',
    freePrice: 'Ücretsiz',
    businesses: 'İşletme sayısı',
    upTo: (n: number) => `${n} işletmeye kadar`,
    extraBusinesses: 'Ek işletme',
    extraCell: (max: number, price: string) => `En çok +${max} · ${price}/ay`,
    addable: (price: string) => `Eklenebilir · ${price}/ay`,
    noLimit: 'Sınırsız',
    yes: 'Var',
    no: 'Yok',
    core: 'Çekirdek (ücretsiz)',
    modules: 'Modüller',
    scroll: 'Tabloyu yana kaydırabilirsiniz.',
    freeHeader: FREE_TIER.nameTr,
    freeNote: 'Deneme sonrası',
  },
  en: {
    eyebrow: 'Comparison',
    title: 'What is free, what is a module?',
    lead: 'The core features are in the free General plan; everything else is a module you add one by one.',
    leadContact: (name: string) => ` The ${name} price is agreed in a meeting, based on your branches.`,
    caption: 'Plan comparison: number of businesses and the features in each plan',
    feature: 'Feature',
    price: 'Monthly price',
    perBusiness: (price: string) => `${price}/mo per business`,
    planPrice: (price: string) => `${price}/mo`,
    customPrice: 'Custom price',
    bookMeeting: 'Book a meeting',
    freePrice: 'Free',
    businesses: 'Businesses',
    upTo: (n: number) => `Up to ${n} businesses`,
    extraBusinesses: 'Extra businesses',
    extraCell: (max: number, price: string) => `Up to +${max} · ${price}/mo`,
    addable: (price: string) => `Add-on · ${price}/mo`,
    noLimit: 'No limit',
    yes: 'Included',
    no: 'Not included',
    core: 'Core (free)',
    modules: 'Modules',
    scroll: 'You can scroll the table sideways.',
    freeHeader: FREE_TIER.nameEn,
    freeNote: 'After the trial',
  },
} as const;

const always = () => true;

function coreRows(locale: Locale): Row[] {
  const tr = locale === 'tr';
  return [
    {
      key: 'qr-google',
      label: tr
        ? 'QR kod ve Google yorum sayfasına yönlendirme, bağlantı her gün kontrol edilir'
        : 'QR codes and links to your Google review page, checked every day',
      has: always,
      free: true,
    },
    {
      key: 'inbox',
      label: tr
        ? 'Geri bildirim kutusu, e-postayla yanıt ve yanıt şablonları'
        : 'Feedback inbox, e-mail replies and reply templates',
      has: always,
      free: true,
    },
    {
      key: 'alerts',
      label: tr
        ? 'Düşük puanda e-posta ve telefon bildirimi, haftalık özet e-postası'
        : 'E-mail and phone notification for low ratings, weekly summary e-mail',
      has: always,
      free: true,
    },
    {
      key: 'print-kit',
      label: tr
        ? 'Masa kartı, çıkartma ve Wi-Fi QR’lı baskı kiti'
        : 'Print kit: table cards, stickers and a Wi-Fi QR',
      has: always,
      free: true,
    },
    {
      key: 'qr-report',
      label: tr ? 'QR noktası raporu (hangi QR okutuluyor, puan getiriyor)' : 'QR point report (which code gets scanned and rated)',
      has: always,
      free: true,
    },
    {
      key: 'google-profile',
      label: tr ? 'Google profil analizi ve yakındaki işletmelerle karşılaştırma' : 'Google profile check and nearby business comparison',
      has: always,
      free: true,
    },
    { key: 'customers', label: tr ? 'Müşteri listesi' : 'Customer list', has: always, free: true },
    {
      key: 'analytics',
      label: tr ? 'Analitik raporlar ve CSV dışa aktarma' : 'Analytics reports and CSV export',
      has: always,
      free: true,
    },
    { key: 'team', label: tr ? 'Sınırsız ekip üyesi' : 'Unlimited team members', has: always, free: true },
  ];
}

/** Clearer labels than the admin catalogue names; others fall back to PLAN_MODULES. */
const MODULE_LABELS: Record<string, { tr: string; en: string }> = {
  externalPlatforms: {
    tr: `Google dışındaki ${REVIEW_PLATFORM_COUNT - 1} yorum platformu (Yemeksepeti, Booking.com…)`,
    en: `The other ${REVIEW_PLATFORM_COUNT - 1} review platforms (Booking.com, Tripadvisor…)`,
  },
  menu: { tr: 'Dijital QR menü ve menü analitiği', en: 'Digital QR menu and menu analytics' },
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
const MODULE_ORDER = ['externalPlatforms', 'menu', 'pulseAi', 'aiAnalytics', 'loyalty', 'surveys', 'googleReviews'];

function moduleRows(locale: Locale, prices: readonly AddonPrice[]): Row[] {
  const modules = [...PLAN_MODULES];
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
      addon: (p: PublicPlan) => addonPriceOn(p, m.key, prices),
      // The free plan switches every module off (FREE_TIER.moduleKeys is empty).
      free: (FREE_TIER.moduleKeys as readonly string[]).includes(m.key),
    }));
  rows.push({
    key: 'priority-support',
    label: locale === 'tr' ? 'Öncelikli destek' : 'Priority support',
    has: (p: PublicPlan) => p.features.some((f) => /öncelikli destek|priority support/i.test(f)),
    free: false,
  });
  return rows;
}

/** Monthly price of one extra business in the page's currency, or null. */
function extraUnit(p: PublicPlan): number | null {
  const offer = p.extraBusiness;
  if (!offer || p.maxBusinesses == null) return null;
  const unit = p.tryPrices ? offer.tryMonthly : offer.usdMonthly;
  return unit != null && unit > 0 ? unit : null;
}

/** Per-business plan: the price covers one business and each further one costs the same. */
function isPerBusiness(p: PublicPlan): boolean {
  return !p.contactSales && p.maxBusinesses === 1 && extraUnit(p) === effectiveMonthlyPrice(p);
}

/** "₺249" / "$5" — one extra business a month in the page's currency, or null. */
function extraPrice(p: PublicPlan, locale: Locale): { max: number; price: string } | null {
  const offer = p.extraBusiness;
  if (!offer || p.maxBusinesses == null || isPerBusiness(p)) return null;
  const unit = p.tryPrices ? offer.tryMonthly : offer.usdMonthly;
  if (unit == null || unit <= 0) return null;
  const price = p.tryPrices
    ? new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
        style: 'currency',
        currency: 'TRY',
        maximumFractionDigits: 0,
      }).format(unit)
    : `$${unit.toLocaleString('en-US')}`;
  return { max: offer.max, price };
}

function Cell({
  on,
  featured,
  muted,
  copy,
}: {
  on: boolean | string;
  featured: boolean;
  muted?: boolean;
  copy: (typeof COPY)[Locale];
}) {
  const bg = featured ? 'bg-[#F4FBDC]' : muted ? 'bg-[#FAFAFA]' : '';
  if (typeof on === 'string') {
    return <td className={`px-4 py-3.5 text-center align-middle text-[14px] text-[#525252] ${bg}`}>{on}</td>;
  }
  return (
    <td className={`px-4 py-3.5 text-center align-middle ${bg}`}>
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

export default function PlanComparisonTable({
  locale,
  plans,
  showFree: showFreeProp = false,
  addonRows = [],
}: {
  locale: Locale;
  plans: PublicPlan[];
  /** Adds a first column for the free plan. */
  showFree?: boolean;
  /** Add-on module prices; modules sold on their own get a price instead of a dash. */
  addonRows?: readonly ModuleAddonRow[];
}) {
  if (plans.length === 0 || !plans.every((p) => p.modulesManaged ?? p.moduleKeys.length > 0)) return null;
  const copy = COPY[locale];
  // Genel (the free base plan) is itself the free column.
  const showFree = showFreeProp && !plans.some((p) => p.freeBase);
  const prices = moduleAddonPrices(addonRows);
  const groups = [
    { key: 'core', title: copy.core, rows: coreRows(locale) },
    { key: 'modules', title: copy.modules, rows: moduleRows(locale, prices) },
  ];
  const colSpan = plans.length + 1 + (showFree ? 1 : 0);
  const base = `/${locale}`;
  const contactPlan = plans.find((p) => p.contactSales);
  const lead = `${copy.lead}${contactPlan ? copy.leadContact(contactPlan.name) : ''}`;
  const extras = plans.map((p) => extraPrice(p, locale));
  const hasExtras = extras.some((e) => e != null);

  return (
    <section aria-labelledby="pricing-compare-title" className={`border-t border-[#EDEDED] ${SECTION_Y}`}>
      <div className={CONTAINER}>
        <SectionHeader id="pricing-compare-title" eyebrow={copy.eyebrow} title={copy.title} lead={lead} />
        <p className="mt-6 text-[13px] text-[#737373] md:hidden">{copy.scroll}</p>
        <div
          className="mt-4 overflow-x-auto rounded-[var(--rt-r-lg)] border border-[#EDEDED] md:mt-10"
          role="region"
          aria-labelledby="pricing-compare-title"
          tabIndex={0}
        >
          <table
            className={`w-full ${showFree ? 'min-w-[760px]' : 'min-w-[640px]'} border-collapse text-left text-[15px] leading-[1.5] text-[#0A0A0A]`}
          >
            <caption className="sr-only">{copy.caption}</caption>
            <thead>
              <tr className="border-b border-[#EDEDED] bg-[#FAFAFA]">
                <th
                  scope="col"
                  className={`${showFree ? 'w-[36%]' : 'w-[44%]'} px-4 py-4 text-[14px] font-medium text-[#525252] sm:px-6`}
                >
                  {copy.feature}
                </th>
                {showFree ? (
                  <th scope="col" className="px-4 py-4 text-center text-[16px] font-semibold text-[#525252]">
                    {copy.freeHeader}
                    <span className="block text-[12px] font-normal text-[#737373]">{copy.freeNote}</span>
                  </th>
                ) : null}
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
                  {copy.price}
                </th>
                {showFree ? (
                  <td className="bg-[#FAFAFA] px-4 py-3.5 text-center font-semibold text-[#525252]">{copy.freePrice}</td>
                ) : null}
                {plans.map((p) => (
                  <td
                    key={p.id}
                    className={`px-4 py-3.5 text-center text-[14px] font-semibold ${p.isFeatured ? 'bg-[#F4FBDC]' : ''}`}
                  >
                    {p.contactSales ? (
                      <>
                        {copy.customPrice}
                        <Link
                          href={`${base}${FRANCHISE_CONTACT_PATH}`}
                          className="mt-1 block text-[13px] font-normal underline decoration-[#C6F24E] decoration-2 underline-offset-2 hover:text-[#0A0A0A]"
                        >
                          {copy.bookMeeting}
                        </Link>
                      </>
                    ) : p.freeBase ? (
                      copy.freePrice
                    ) : isPerBusiness(p) ? (
                      copy.perBusiness(formatPlanPrice(p, locale))
                    ) : (
                      copy.planPrice(formatPlanPrice(p, locale))
                    )}
                  </td>
                ))}
              </tr>
              <tr className="border-b border-[#EDEDED]">
                <th scope="row" className="px-4 py-3.5 font-normal sm:px-6">
                  {copy.businesses}
                </th>
                {showFree ? (
                  <td className="bg-[#FAFAFA] px-4 py-3.5 text-center font-semibold text-[#525252]">
                    {businessCountLabel(FREE_TIER.maxBusinesses, locale)}
                  </td>
                ) : null}
                {plans.map((p) => (
                  <td
                    key={p.id}
                    className={`px-4 py-3.5 text-center font-semibold ${p.isFeatured ? 'bg-[#F4FBDC]' : ''}`}
                  >
                    {p.maxBusinesses == null
                      ? copy.noLimit
                      : isPerBusiness(p)
                        ? copy.upTo(p.maxBusinesses + (p.extraBusiness?.max ?? 0))
                        : businessCountLabel(p.maxBusinesses, locale)}
                  </td>
                ))}
              </tr>
              {hasExtras ? (
                <tr className="border-b border-[#EDEDED]">
                  <th scope="row" className="px-4 py-3.5 font-normal sm:px-6">
                    {copy.extraBusinesses}
                  </th>
                  {showFree ? <Cell on={false} featured={false} muted copy={copy} /> : null}
                  {plans.map((p, i) => {
                    const e = extras[i];
                    return e ? (
                      <td
                        key={p.id}
                        className={`px-4 py-3.5 text-center text-[14px] ${p.isFeatured ? 'bg-[#F4FBDC]' : ''}`}
                      >
                        {copy.extraCell(e.max, e.price)}
                      </td>
                    ) : (
                      <Cell key={p.id} on={false} featured={p.isFeatured} copy={copy} />
                    );
                  })}
                </tr>
              ) : null}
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
                    {showFree ? <Cell on={row.free} featured={false} muted copy={copy} /> : null}
                    {plans.map((p) => {
                      const has = row.has(p);
                      const addon = has ? null : (row.addon?.(p) ?? null);
                      return (
                        <Cell
                          key={p.id}
                          on={addon ? copy.addable(formatAddonPrice(addon, locale)) : has}
                          featured={p.isFeatured}
                          copy={copy}
                        />
                      );
                    })}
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
