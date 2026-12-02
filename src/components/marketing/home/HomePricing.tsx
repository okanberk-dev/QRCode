import Link from 'next/link';
import { Check } from 'lucide-react';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { businessCountLabel } from '@/lib/plan-catalog';
import { addonPriceOn, formatAddonPrice, formatPlanPrice } from '@/lib/plan-offer';
import { moduleAddonPrices } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { trialFactsLine } from '@/lib/company-constants';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';

/**
 * Homepage pricing teaser (server component): one compact card per active
 * plan from the SubscriptionPlan table (the same getActivePlans the /pricing
 * page uses, so prices never differ), the trial facts and a link to the full
 * comparison. Each card names at most three differences, derived from the
 * plan's modules: the cheapest plan lists the core loop, the next ones
 * "everything in <previous>" plus the modules they add. Renders nothing when
 * there are no plans.
 */

type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    title: 'Paketler ve fiyatlar',
    lead: 'QR geri bildirim akışı, yorum yönlendirme ve e-postayla yanıt her pakette vardır; paketler işletme sayısı ve açtıkları modüllerle ayrılır.',
    perMonth: '/ay',
    vat: 'KDV dahil',
    recommended: 'Önerilen',
    compare: 'Tüm özellikleri karşılaştırın',
    freeAfterTrial:
      'Deneme bittiğinde tek işletmeniz varsa ücretsiz pakette devam edersiniz: tek işletme ve yalnız Google yönlendirmesi.',
    includedWithExtras: (n: number, max: number) => `${n} işletme dahil · en çok +${max} ek işletme`,
    everything: (name: string) => `${name} paketindeki her şey`,
    // No suffix after the amount: it is DB data and a suffix ('dan / 'den)
    // would follow its last digit.
    addons: (price: string) =>
      `Paketinizde olmayan bir modülü bir üst pakete geçmeden de ekleyebilirsiniz. En düşük modül fiyatı aylık ${price}.`,
    core: [`QR geri bildirim ve ${REVIEW_PLATFORM_COUNT} yorum platformuna yönlendirme`, 'Geri bildirim kutusu ve e-postayla yanıt'],
  },
  en: {
    title: 'Plans and prices',
    lead: 'The QR feedback flow, review links and e-mail replies are in every plan; plans differ by how many businesses they cover and which modules they switch on.',
    perMonth: '/mo',
    vat: 'VAT included',
    recommended: 'Recommended',
    compare: 'Compare all features',
    freeAfterTrial:
      'When the trial ends and you have one business, you continue on the free plan: one business and links to Google only.',
    includedWithExtras: (n: number, max: number) =>
      `${n === 1 ? '1 business' : `${n} businesses`} included · up to +${max} extra`,
    everything: (name: string) => `Everything in ${name}`,
    addons: (price: string) =>
      `You can also add a module your plan does not include without moving up a plan, from ${price}/month.`,
    core: [`QR feedback and links to ${REVIEW_PLATFORM_COUNT} review platforms`, 'Feedback inbox and e-mail replies'],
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
  // Plans that do not manage modules: the admin's own bullets.
  if (plan.moduleKeys.length === 0) return plan.features.slice(0, 3);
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
            return (
              <li
                key={plan.id}
                className={`relative flex flex-col rounded-[var(--rt-r-lg)] bg-[image:var(--rt-grad-plan-card)] p-6 sm:p-8 ${
                  plan.isFeatured
                    ? 'mt-3 border-2 border-[var(--rt-brand-500)] md:mt-0'
                    : 'border border-[var(--rt-line)]'
                }`}
              >
                {plan.isFeatured ? (
                  <span className="rt-badge absolute -top-[11px] left-6 bg-[#C6F24E] text-[#0A0A0A] sm:left-8">
                    {copy.recommended}
                  </span>
                ) : null}
                <h3 className="rt-t-h5">{plan.name}</h3>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-[40px] leading-none text-[#0A0A0A] tabular-nums">
                    {formatPlanPrice(plan, locale)}
                  </span>
                  <span className="text-[15px] text-[#525252]">{copy.perMonth}</span>
                </p>
                {plan.tryPrices ? <p className="mt-1 text-[13px] text-[#737373]">{copy.vat}</p> : null}
                {plan.maxBusinesses != null ? (
                  <p className="mt-5 text-[15px] font-semibold text-[#0A0A0A]">
                    {plan.extraBusiness
                      ? copy.includedWithExtras(plan.maxBusinesses, plan.extraBusiness.max)
                      : businessCountLabel(plan.maxBusinesses, locale)}
                  </p>
                ) : null}
                <ul className="mt-4 space-y-3">
                  {keyDifferences(plan, previous, locale).map((line) => (
                    <li key={line} className="flex items-start gap-3 text-[15px] leading-[1.5] text-[#0A0A0A]">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EAF9B8]"
                      >
                        <Check size={12} className="text-[var(--rt-brand-700)]" strokeWidth={2.5} />
                      </span>
                      {line}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>

        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <p className="text-[15px] text-[#525252]">{trialFactsLine(locale)}</p>
          <p className="max-w-[640px] text-[14px] leading-[1.6] text-[#737373]">{copy.freeAfterTrial}</p>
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
