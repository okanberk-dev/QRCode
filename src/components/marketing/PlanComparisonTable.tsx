import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { PLAN_MODULES, isMembershipModule } from '@/lib/plan-modules-catalog';
import { FREE_TIER } from '@/lib/free-tier';
import { moduleAddonPrices, type ModuleAddonRow } from '@/lib/module-addons';
import { addonPriceOn, effectiveMonthlyPrice, formatAddonPrice, formatPlanPrice, type AddonPrice } from '@/lib/plan-offer';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';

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
 * monthly add-on shows "Eklenebilir, ₺249/ay" instead of a dash (CLAUDE.md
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
  /** Comes with every paid membership (staff hours): on a free plan, with any module. */
  membership?: boolean;
}

const COPY = {
  tr: {
    title: 'Ne ücretsiz, ne modül?',
    lead: 'Çekirdek özellikler ücretsiz Genel pakette vardır, diğerleri tek tek eklenen modüllerdir. Mesai takibi ücretli her üyeliğe dahildir.',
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
    extraCell: (max: number, price: string) => `En çok +${max}, her biri ${price}/ay`,
    addable: (price: string) => `Eklenebilir, ${price}/ay`,
    withAnyModule: 'Her modülle birlikte',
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
    title: 'What is free, what is a module?',
    lead: 'The core features are in the free General plan; the others are modules you add one by one. Staff hours come with every paid membership.',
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
    extraCell: (max: number, price: string) => `Up to +${max}, ${price}/mo each`,
    addable: (price: string) => `Add-on, ${price}/mo`,
    withAnyModule: 'With any module',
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
  attendance: {
    tr: 'Mesai takibi: kapıdaki QR kodla personel giriş çıkışı ve haftalık rapor',
    en: 'Staff hours: in and out with the QR code at the door, and a weekly report',
  },
  googleReviews: {
    tr: 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
    en: 'Reply to Google reviews from the panel (once Google opens access)',
  },
};

/** Reading order: what every plan has first, the top tier's module last. */
const MODULE_ORDER = [
  'externalPlatforms',
  'menu',
  'pulseAi',
  'aiAnalytics',
  'loyalty',
  'surveys',
  'attendance',
  'googleReviews',
];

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
      has: (p: PublicPlan) => p.moduleKeys.includes(m.key) || (isMembershipModule(m.key) && !p.freeBase),
      membership: isMembershipModule(m.key),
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

function Cell({ on, featured, copy }: { on: boolean | string; featured: boolean; copy: (typeof COPY)[Locale] }) {
  return (
    <td data-on={featured || undefined}>
      {typeof on === 'string' ? (
        <span className="rt-cell" data-kind="text">
          {on}
        </span>
      ) : (
        <span className="rt-cell" data-kind={on ? 'yes' : 'no'}>
          <span className="sr-only">{on ? copy.yes : copy.no}</span>
        </span>
      )}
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
  const on = (p: PublicPlan) => p.isFeatured || undefined;

  return (
    <section aria-labelledby="pricing-compare-title" className="pb-[72px] lg:pb-[112px]">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="pricing-compare-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{lead}</p>
          </div>
        </div>
        {colSpan > 3 ? <p className="rt-hint mb-2 md:hidden">{copy.scroll}</p> : null}
        <div className="rt-table-wrap" role="region" aria-labelledby="pricing-compare-title" tabIndex={0}>
          <table className="rt-table rt-table--plans" style={{ '--rt-plan-cols': colSpan - 1 } as CSSProperties}>
            <caption className="sr-only">{copy.caption}</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{copy.feature}</span>
                </th>
                {showFree ? (
                  <th scope="col">
                    {copy.freeHeader}
                    <small>{copy.freeNote}</small>
                  </th>
                ) : null}
                {plans.map((p) => (
                  <th key={p.id} scope="col" data-on={on(p)}>
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{copy.price}</th>
                {showFree ? <td>{copy.freePrice}</td> : null}
                {plans.map((p) => (
                  <td key={p.id} data-on={on(p)}>
                    {p.contactSales ? (
                      <>
                        {copy.customPrice}
                        <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-link mt-1 block w-fit">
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
              <tr>
                <th scope="row">{copy.businesses}</th>
                {showFree ? <td>{businessCountLabel(FREE_TIER.maxBusinesses, locale)}</td> : null}
                {plans.map((p) => (
                  <td key={p.id} data-on={on(p)}>
                    {p.maxBusinesses == null
                      ? copy.noLimit
                      : isPerBusiness(p)
                        ? copy.upTo(p.maxBusinesses + (p.extraBusiness?.max ?? 0))
                        : businessCountLabel(p.maxBusinesses, locale)}
                  </td>
                ))}
              </tr>
              {hasExtras ? (
                <tr>
                  <th scope="row">{copy.extraBusinesses}</th>
                  {showFree ? <Cell on={false} featured={false} copy={copy} /> : null}
                  {plans.map((p, i) => {
                    const e = extras[i];
                    // No limit already covers every business: a dash would read as "not possible".
                    return e ? (
                      <td key={p.id} data-on={on(p)}>
                        {copy.extraCell(e.max, e.price)}
                      </td>
                    ) : (
                      <Cell key={p.id} on={p.maxBusinesses == null ? copy.noLimit : false} featured={p.isFeatured} copy={copy} />
                    );
                  })}
                </tr>
              ) : null}
            </tbody>
            {groups.map((group) => (
              <tbody key={group.key}>
                <tr data-group="">
                  <th scope="rowgroup" colSpan={colSpan}>
                    {group.title}
                  </th>
                </tr>
                {group.rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row">{row.label}</th>
                    {showFree ? <Cell on={row.free} featured={false} copy={copy} /> : null}
                    {plans.map((p) => {
                      const has = row.has(p);
                      const addon = has ? null : (row.addon?.(p) ?? null);
                      return (
                        <Cell
                          key={p.id}
                          on={
                            addon
                              ? copy.addable(formatAddonPrice(addon, locale))
                              : has || (row.membership ? copy.withAnyModule : false)
                          }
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
