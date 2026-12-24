import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { formatMonthlyPrice, formatPlanPrice, planIncludes } from '@/lib/plan-offer';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';

/**
 * Plan comparison on /pricing (server component): one column per plan and,
 * last, what stays on without a payment (free use, src/lib/free-tier.ts).
 * Every cell comes from the plan data: the price row from the plan price, the
 * business rows from `maxBusinesses` + `extraBusiness`, the feature rows from
 * `moduleKeys` (the same list src/lib/plan-modules.ts switches on for the
 * owner's businesses), so the table cannot promise what a plan does not switch
 * on. Rendered only when every plan manages its modules (`moduleKeys` is empty
 * otherwise, see toPublicPlan).
 *
 * The core rows are on in every plan and with free use; no module is.
 * A contact-sales plan (Franchise) shows "Size özel fiyat" with a link to the
 * meeting form instead of a price, and no business limit.
 */

type Locale = 'tr' | 'en';

interface Row {
  key: string;
  label: string;
  /** The page that explains the feature (locale prefix added at render). */
  href?: string;
  has: (p: PublicPlan) => boolean;
  free: boolean;
}

const COPY = {
  tr: {
    title: 'Hangi pakette ne var?',
    lead: 'Son sütun, ödeme yapmadığınızda açık kalanları gösterir.',
    caption: 'Paket karşılaştırması: fiyat, işletme sayısı ve her paketteki özellikler',
    feature: 'Özellik',
    price: 'Aylık fiyat',
    perMonth: (price: string) => `${price}/ay`,
    customPrice: 'Size özel fiyat',
    bookMeeting: 'Görüşme planlayın',
    businesses: 'Pakete dahil işletme',
    extraBusinesses: 'Her ek işletme',
    noLimit: 'Sınırsız',
    yes: 'Var',
    no: 'Yok',
    modules: 'Paketle açılanlar',
    core: 'Ödeme yapmasanız da açık kalanlar',
    scroll: 'Tabloyu yana kaydırabilirsiniz.',
    freeHeader: 'Ödeme yapmazsanız',
    freePrice: 'Ücretsiz',
    freeBusinesses: 'Mevcut işletmeleriniz',
  },
  en: {
    title: 'What is in each plan?',
    lead: 'The last column shows what stays on if you do not pay.',
    caption: 'Plan comparison: price, number of businesses and the features in each plan',
    feature: 'Feature',
    price: 'Monthly price',
    perMonth: (price: string) => `${price}/mo`,
    customPrice: 'Custom price',
    bookMeeting: 'Book a meeting',
    businesses: 'Businesses included',
    extraBusinesses: 'Each extra business',
    noLimit: 'No limit',
    yes: 'Included',
    no: 'Not included',
    modules: 'What a plan turns on',
    core: 'What stays on without a payment too',
    scroll: 'You can scroll the table sideways.',
    freeHeader: 'If you do not pay',
    freePrice: 'Free',
    freeBusinesses: 'The ones you have',
  },
} as const;

const CORE_ROWS: readonly { key: string; tr: string; en: string; href?: string }[] = [
  {
    key: 'qr-google',
    tr: 'Değerlendirme QR kodları ve Google yorum sayfasına yönlendirme',
    en: 'Rating QR codes and links to your Google review page',
    href: '/features/qr-codes',
  },
  {
    key: 'inbox',
    tr: 'Özel geri bildirim, e-postayla yanıt ve yanıt şablonları',
    en: 'Private feedback, e-mail replies and reply templates',
    href: '/features/review-management',
  },
  {
    key: 'alerts',
    tr: 'Düşük puanda e-posta ve telefon bildirimi, haftalık özet',
    en: 'E-mail and phone alerts for low ratings, a weekly summary',
  },
  {
    key: 'print-kit',
    tr: 'Masa kartı, çıkartma ve Wi-Fi QR’lı baskı kiti',
    en: 'Print kit: table cards, stickers and a Wi-Fi QR',
  },
  {
    key: 'google-profile',
    tr: 'Google profil analizi ve yakındaki işletmelerle karşılaştırma',
    en: 'Google profile check and nearby business comparison',
    href: '/features/google-reviews',
  },
  {
    key: 'analytics',
    tr: 'Analitik raporlar, müşteri listesi ve CSV dışa aktarma',
    en: 'Analytics reports, the customer list and CSV export',
    href: '/features/analytics-reports',
  },
  { key: 'team', tr: 'Sınırsız ekip üyesi', en: 'Unlimited team members' },
];

/** Module rows in reading order; a module missing here uses its catalogue name. */
const MODULE_ROWS: readonly { key: string; tr: string; en: string; href?: string }[] = [
  {
    key: 'attendance',
    tr: 'Mesai takibi: kapıdaki QR kodla giriş çıkış, vardiya planı ve haftalık rapor',
    en: 'Staff hours: check-in with the QR code at the door, a shift plan and a weekly report',
    href: '/features/attendance',
  },
  { key: 'menu', tr: 'Dijital QR menü ve menü analitiği', en: 'Digital QR menu and menu analytics', href: '/features/menu' },
  {
    key: 'externalPlatforms',
    tr: `Google dışındaki ${REVIEW_PLATFORM_COUNT - 1} yorum platformu (Yemeksepeti, Booking.com…)`,
    en: `The other ${REVIEW_PLATFORM_COUNT - 1} review platforms (Booking.com, Tripadvisor…)`,
    href: '/integrations',
  },
  { key: 'surveys', tr: 'Müşteri anketleri', en: 'Customer surveys', href: '/features/surveys' },
  { key: 'loyalty', tr: 'Dijital sadakat kartı', en: 'Digital loyalty card', href: '/features/loyalty' },
  { key: 'pulseAi', tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts', href: '/features/pulse-ai' },
  {
    key: 'aiAnalytics',
    tr: 'Yapay zekâyla yorum temaları ve haftalık içgörü',
    en: 'AI review themes and a weekly insight',
  },
  {
    key: 'googleReviews',
    tr: 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
    en: 'Reply to Google reviews from the panel (once Google opens access)',
  },
];

function coreRows(locale: Locale): Row[] {
  return CORE_ROWS.map((r) => ({ key: r.key, label: r[locale], href: r.href, has: () => true, free: true }));
}

function moduleRows(locale: Locale): Row[] {
  const listed = new Set(MODULE_ROWS.map((r) => r.key));
  const rows = [...MODULE_ROWS, ...PLAN_MODULES.filter((m) => !listed.has(m.key))];
  return [
    ...rows.map((r) => ({
      key: r.key,
      label: r[locale],
      href: 'href' in r ? r.href : undefined,
      has: (p: PublicPlan) => planIncludes(p, r.key),
      free: false,
    })),
    {
      key: 'priority-support',
      label: locale === 'tr' ? 'Birebir kurulum ve öncelikli destek' : 'One-to-one onboarding and priority support',
      has: (p: PublicPlan) => p.contactSales === true,
      free: false,
    },
  ];
}

/** "₺500" / "$10" — one extra business a month in the page's currency, or null. */
function extraPrice(p: PublicPlan, locale: Locale): string | null {
  const offer = p.extraBusiness;
  if (!offer || offer.tryMonthly == null) return null;
  return formatMonthlyPrice({ monthlyTry: offer.tryMonthly, monthlyUsd: offer.usdMonthly }, locale);
}

function Cell({ on, featured, copy }: { on: boolean; featured?: boolean; copy: (typeof COPY)[Locale] }) {
  return (
    <td data-on={featured || undefined}>
      <span className="rt-cell" data-kind={on ? 'yes' : 'no'}>
        <span className="sr-only">{on ? copy.yes : copy.no}</span>
      </span>
    </td>
  );
}

export default function PlanComparisonTable({ locale, plans }: { locale: Locale; plans: PublicPlan[] }) {
  if (plans.length === 0 || !plans.every((p) => p.modulesManaged ?? p.moduleKeys.length > 0)) return null;
  const copy = COPY[locale];
  const base = `/${locale}`;
  const groups = [
    { key: 'modules', title: copy.modules, rows: moduleRows(locale) },
    { key: 'core', title: copy.core, rows: coreRows(locale) },
  ];
  const colSpan = plans.length + 2;
  const on = (p: PublicPlan) => p.isFeatured || undefined;

  return (
    <section aria-labelledby="pricing-compare-title" className="pb-[56px] lg:pb-[88px]">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="pricing-compare-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
        </div>
        <p className="rt-hint mb-2 md:hidden">{copy.scroll}</p>
        <div className="rt-table-wrap" role="region" aria-labelledby="pricing-compare-title" tabIndex={0}>
          <table className="rt-table rt-table--plans" style={{ '--rt-plan-cols': colSpan - 1 } as CSSProperties}>
            <caption className="sr-only">{copy.caption}</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{copy.feature}</span>
                </th>
                {plans.map((p) => (
                  <th key={p.id} scope="col" data-on={on(p)}>
                    {p.name}
                  </th>
                ))}
                <th scope="col">{copy.freeHeader}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">{copy.price}</th>
                {plans.map((p) => (
                  <td key={p.id} data-on={on(p)}>
                    {p.contactSales ? (
                      <>
                        {copy.customPrice}
                        <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-link mt-1 block w-fit">
                          {copy.bookMeeting}
                        </Link>
                      </>
                    ) : (
                      copy.perMonth(formatPlanPrice(p, locale))
                    )}
                  </td>
                ))}
                <td>{copy.freePrice}</td>
              </tr>
              <tr>
                <th scope="row">{copy.businesses}</th>
                {plans.map((p) => (
                  <td key={p.id} data-on={on(p)}>
                    {p.maxBusinesses == null ? copy.noLimit : businessCountLabel(p.maxBusinesses, locale)}
                  </td>
                ))}
                <td>{copy.freeBusinesses}</td>
              </tr>
              <tr>
                <th scope="row">{copy.extraBusinesses}</th>
                {plans.map((p) => {
                  const extra = extraPrice(p, locale);
                  // No limit already covers every business: a dash would read as "not possible".
                  if (extra || p.maxBusinesses == null) {
                    return (
                      <td key={p.id} data-on={on(p)}>
                        {extra ? copy.perMonth(extra) : copy.noLimit}
                      </td>
                    );
                  }
                  return <Cell key={p.id} on={false} featured={p.isFeatured} copy={copy} />;
                })}
                <Cell on={false} copy={copy} />
              </tr>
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
                    <th scope="row">
                      {row.href ? (
                        <Link href={`${base}${row.href}`} className="rt-link">
                          {row.label}
                        </Link>
                      ) : (
                        row.label
                      )}
                    </th>
                    {plans.map((p) => (
                      <Cell key={p.id} on={row.has(p)} featured={p.isFeatured} copy={copy} />
                    ))}
                    <Cell on={row.free} copy={copy} />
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
