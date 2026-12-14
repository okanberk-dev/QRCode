import Link from 'next/link';
import { ArrowRight, Building2, Check, Sparkles } from 'lucide-react';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { addonPriceOn, effectiveMonthlyPrice, formatAddonPrice, formatPlanPrice } from '@/lib/plan-offer';
import { moduleAddonPrices } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { trialFactsLine } from '@/lib/company-constants';
import { moduleName } from '@/lib/module-addon-copy';

/**
 * Homepage pricing teaser (server component): one compact card per active
 * plan from the SubscriptionPlan table (the same getActivePlans the /pricing
 * page uses, so prices never differ), the trial facts and a link to the full
 * comparison. Each card names at most three differences, derived from the
 * plan's modules: the cheapest plan lists the core loop, the next ones
 * "everything in <previous>" plus the modules they add. Renders nothing when
 * there are no plans.
 *
 * Per-business plans (CLAUDE.md §15.2: the price covers one business, each
 * further business costs the same) show "/ işletme / ay" and how many
 * businesses a card payment covers; a contact-sales plan (Franchise) shows no
 * price and links to the meeting form.
 */

type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    title: 'Ücretsiz başlayın, modülleri tek tek ekleyin',
    lead: 'QR geri bildirim akışı, Google yönlendirmesi ve e-postayla yanıt ücretsiz Genel pakette. Menü, Pulse AI, sadakat kartı gibi modülleri tek tek eklersiniz; yalnız kullandığınız için ödersiniz.',
    free: 'Ücretsiz',
    freeBaseBusinesses: (price: string) => `1 işletme ücretsiz · ek işletme ${price}/ay`,
    modulesTitle: 'Modül fiyatları (aylık, KDV dahil)',
    perMonth: '/ay',
    perBusiness: '/ işletme / ay',
    vat: 'KDV dahil',
    recommended: 'Önerilen',
    contactBadge: 'Kurumsal',
    customPrice: 'Size özel fiyat',
    customSub: 'Şube sayınıza göre görüşmede belirlenir',
    bookMeeting: 'Görüşme planlayın',
    upTo: (n: number) => `${n} işletmeye kadar kartla ödeme`,
    unlimited: 'Sınırsız şube',
    compare: 'Tüm özellikleri karşılaştırın',
    freeAfterTrial:
      '14 gün tüm modüller açık. Deneme bitince ücretsiz Genel pakette devam edersiniz; istediğiniz modülü o zaman eklersiniz.',
    includedWithExtras: (n: number, max: number) => `${n} işletme dahil · en çok +${max} ek işletme`,
    everything: (name: string) => `${name} paketindeki her şey`,
    // No suffix after the amount: it is DB data and a suffix ('dan / 'den)
    // would follow its last digit.
    addons: (price: string) => `Her modül ayrı satılır; en düşük modül fiyatı aylık ${price}.`,
    core: ['QR geri bildirim ve Google yorum sayfasına yönlendirme', 'Geri bildirim kutusu ve e-postayla yanıt'],
  },
  en: {
    title: 'Start free, add modules one by one',
    lead: 'The QR feedback flow, Google links and e-mail replies are in the free General plan. Add the menu, Pulse AI, the loyalty card and other modules one by one; pay only for what you use.',
    free: 'Free',
    freeBaseBusinesses: (price: string) => `1 business free · extra business ${price}/mo`,
    modulesTitle: 'Module prices (per month)',
    perMonth: '/mo',
    perBusiness: '/ business / mo',
    vat: 'VAT included',
    recommended: 'Recommended',
    contactBadge: 'Enterprise',
    customPrice: 'Custom price',
    customSub: 'Agreed in a meeting, based on your branches',
    bookMeeting: 'Book a meeting',
    upTo: (n: number) => `Up to ${n} businesses by card`,
    unlimited: 'Unlimited branches',
    compare: 'Compare all features',
    freeAfterTrial:
      'Every module is on for 14 days. When the trial ends you continue on the free General plan and add the modules you want.',
    includedWithExtras: (n: number, max: number) =>
      `${n === 1 ? '1 business' : `${n} businesses`} included · up to +${max} extra`,
    everything: (name: string) => `Everything in ${name}`,
    addons: (price: string) => `Each module is sold on its own, from ${price}/month.`,
    core: ['QR feedback and links to your Google review page', 'Feedback inbox and e-mail replies'],
  },
} as const;

/** Module names on the teaser, in the order they are worth mentioning. */
const MODULE_LINES: { key: string; tr: string; en: string }[] = [
  { key: 'menu', tr: 'Dijital QR menü', en: 'Digital QR menu' },
  { key: 'pulseAi', tr: 'Pulse AI yanıt taslakları', en: 'Pulse AI reply drafts' },
  { key: 'loyalty', tr: 'Dijital sadakat kartı', en: 'Digital loyalty card' },
  { key: 'surveys', tr: 'Müşteri anketleri', en: 'Customer surveys' },
  { key: 'aiAnalytics', tr: 'Yapay zekâ içgörüleri', en: 'AI insights' },
  {
    key: 'googleReviews',
    tr: 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)',
    en: 'Reply to Google reviews from the panel (once Google opens access)',
  },
];

export function keyDifferences(plan: PublicPlan, previous: PublicPlan | null, locale: Locale): string[] {
  const copy = COPY[locale];
  // Plans without own modules (Genel), or the contact-sales plan right after Genel: the admin's own bullets.
  if (plan.moduleKeys.length === 0 || (plan.contactSales && !previous)) return plan.features.slice(0, 3);
  const had = new Set(previous?.moduleKeys ?? []);
  const added = MODULE_LINES.filter((m) => plan.moduleKeys.includes(m.key) && !had.has(m.key)).map(
    (m) => m[locale],
  );
  const head = previous ? [copy.everything(previous.name)] : [...copy.core];
  return [...head, ...added].slice(0, 3);
}

export default async function HomePricing({ locale }: { locale: Locale }) {
  const plans = await getActivePlans(locale);
  if (plans.length === 0) return null;
  const copy = COPY[locale];
  const base = `/${locale}`;
  // Cheapest module sold on its own (CLAUDE.md §5.2, §15.2): only modules a
  // plan can really sell (card-paid, deciding its modules, not including it).
  const prices = plans.some((p) => p.paymentProvider === 'paynkolay')
    ? moduleAddonPrices(await getModuleAddonRows())
    : [];
  const addons = prices.filter((m) => plans.some((p) => addonPriceOn(p, m.key, prices) != null));
  const cheapestAddon = addons.reduce<(typeof addons)[number] | null>(
    (best, m) => (!best || m.monthlyTry < best.monthlyTry ? m : best),
    null,
  );

  return (
    <section id="pricing" className="rt-section rt-reveal" aria-labelledby="home-pricing-title">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="home-pricing-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
        </div>

        <ul
          className={`grid grid-cols-1 gap-5 lg:gap-6 ${
            plans.length >= 3 ? 'md:grid-cols-3' : plans.length === 2 ? 'md:grid-cols-2' : ''
          }`}
        >
          {plans.map((plan, i) => {
            const previous = i > 0 && plans[i - 1].moduleKeys.length > 0 ? plans[i - 1] : null;
            const contact = plan.contactSales === true;
            const featured = plan.isFeatured && !contact;
            const unit = plan.extraBusiness ? (plan.tryPrices ? plan.extraBusiness.tryMonthly : plan.extraBusiness.usdMonthly) : null;
            const perBusiness = !contact && plan.maxBusinesses === 1 && unit != null && unit === effectiveMonthlyPrice(plan);
            const muted = featured ? 'text-white/65' : 'text-[#525252]';
            return (
              <li
                key={plan.id}
                className={`relative flex flex-col overflow-hidden rounded-[28px] p-7 sm:p-8 ${
                  featured
                    ? 'bg-[#0A0A0A] text-white shadow-[0_40px_90px_-40px_rgba(10,10,10,0.75)] ring-1 ring-[#C6F24E]/50'
                    : contact
                      ? 'border border-[#0A0A0A]/15 bg-[linear-gradient(160deg,#FFFFFF_0%,#F6F6F2_100%)] text-[#0A0A0A]'
                      : 'border border-[#EDEDED] bg-white text-[#0A0A0A]'
                }`}
              >
                {featured ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#C6F24E]/20 blur-3xl"
                  />
                ) : null}
                <div className="relative">
                  {featured ? (
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#C6F24E] px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-[#0A0A0A]">
                      <Sparkles size={12} strokeWidth={2.5} aria-hidden="true" />
                      {copy.recommended}
                    </span>
                  ) : contact ? (
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-white">
                      <Building2 size={12} strokeWidth={2.5} className="text-[#C6F24E]" aria-hidden="true" />
                      {copy.contactBadge}
                    </span>
                  ) : null}
                  <h3 className={`text-[24px] font-medium leading-[1.15] tracking-[-0.02em] ${featured ? 'text-white' : 'text-[#0A0A0A]'}`}>
                    {plan.name}
                  </h3>
                </div>
                {contact ? (
                  <div className="relative mt-4">
                    <p className="text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-[#0A0A0A]">
                      {copy.customPrice}
                    </p>
                    <p className={`mt-1 text-[13px] ${muted}`}>{copy.customSub}</p>
                  </div>
                ) : (
                  <div className="relative mt-4">
                    <p className="flex flex-wrap items-baseline gap-x-1.5">
                      <span
                        className={`text-[44px] font-medium leading-none tracking-[-0.03em] tabular-nums ${
                          featured ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'
                        }`}
                      >
                        {plan.freeBase ? copy.free : formatPlanPrice(plan, locale)}
                      </span>
                      {plan.freeBase ? null : (
                        <span className={`text-[15px] ${muted}`}>{perBusiness ? copy.perBusiness : copy.perMonth}</span>
                      )}
                    </p>
                    {plan.tryPrices && !plan.freeBase ? <p className={`mt-1 text-[13px] ${muted}`}>{copy.vat}</p> : null}
                  </div>
                )}
                <p className={`relative mt-5 text-[15px] font-semibold ${featured ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'}`}>
                  {contact || plan.maxBusinesses == null
                    ? copy.unlimited
                    : plan.freeBase && plan.maxBusinesses === 1 && unit != null
                      ? copy.freeBaseBusinesses(formatAddonPrice({ monthlyTry: plan.extraBusiness?.tryMonthly ?? unit, monthlyUsd: plan.extraBusiness?.usdMonthly ?? null }, locale))
                      : perBusiness
                      ? copy.upTo(plan.maxBusinesses + (plan.extraBusiness?.max ?? 0))
                      : plan.extraBusiness
                        ? copy.includedWithExtras(plan.maxBusinesses, plan.extraBusiness.max)
                        : businessCountLabel(plan.maxBusinesses, locale)}
                </p>
                <ul className="relative mt-4 flex-1 space-y-3">
                  {keyDifferences(plan, previous, locale).map((line) => (
                    <li
                      key={line}
                      className={`flex items-start gap-3 text-[15px] leading-[1.5] ${featured ? 'text-white' : 'text-[#0A0A0A]'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          featured ? 'bg-[#C6F24E]' : 'bg-[#EAF9B8]'
                        }`}
                      >
                        <Check size={12} className="text-[#0A0A0A]" strokeWidth={2.5} />
                      </span>
                      {line}
                    </li>
                  ))}
                </ul>
                {contact ? (
                  <Link
                    href={`${base}${FRANCHISE_CONTACT_PATH}`}
                    className="relative mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#0A0A0A] px-5 text-[15px] font-medium text-white transition-colors hover:bg-[#1A1A1A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-2"
                  >
                    {copy.bookMeeting}
                    <ArrowRight size={16} strokeWidth={2.25} aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>

        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <p className="text-[15px] text-[#525252]">{trialFactsLine(locale)}</p>
          <p className="max-w-[640px] text-[14px] leading-[1.6] text-[#737373]">{copy.freeAfterTrial}</p>
          {addons.length > 0 ? (
            <div className="mt-2 w-full max-w-[880px]">
              <p className="text-[14px] font-semibold text-[#0A0A0A]">{copy.modulesTitle}</p>
              <ul className="mt-3 flex flex-wrap justify-center gap-2">
                {addons.map((m) => (
                  <li
                    key={m.key}
                    className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-[#EDEDED] bg-white px-3.5 text-[13px] text-[#0A0A0A]"
                  >
                    <span>{moduleName(m.key, locale)}</span>
                    <span className="font-semibold tabular-nums">{formatAddonPrice(m, locale)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {cheapestAddon ? (
            <p className="max-w-[640px] text-[14px] leading-[1.6] text-[#737373]">
              {copy.addons(formatAddonPrice(cheapestAddon, locale))}
            </p>
          ) : null}
          <Link className="rt-link-arrow" href={`${base}/pricing`}>
            {copy.compare}
          </Link>
        </div>
      </div>
    </section>
  );
}
