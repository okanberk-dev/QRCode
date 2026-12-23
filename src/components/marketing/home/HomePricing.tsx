import Link from 'next/link';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel } from '@/lib/plan-catalog';
import { addonPriceOn, effectiveMonthlyPrice, formatAddonPrice, formatPlanPrice } from '@/lib/plan-offer';
import { moduleAddonPrices } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { trialFactsLine } from '@/lib/company-constants';
import { moduleName } from '@/lib/module-addon-copy';

/**
 * Homepage pricing teaser (server component): one card per plan you can buy
 * by card, from the SubscriptionPlan table (the same getActivePlans the
 * /pricing page uses, so prices never differ), the price list of the modules
 * sold one by one, and one row for the contact-sales plan. Each card names at
 * most three differences, derived from the plan's modules: the cheapest plan
 * lists the core loop, the next ones "everything in <previous>" plus the
 * modules they add. Renders nothing when there are no plans.
 *
 * Per-business plans (CLAUDE.md §15.2: the price covers one business, each
 * further business costs the same) show "/ işletme / ay" and how many
 * businesses a card payment covers; a contact-sales plan (Franchise) shows no
 * price and links to the meeting form.
 */

type Locale = 'tr' | 'en';

const COPY = {
  tr: {
    title: 'Ücretsiz başlayın, yalnız kullandığınızı ekleyin',
    lead: 'QR geri bildirim akışı, Google yönlendirmesi ve e-postayla yanıt ücretsiz Genel pakette. Menü, Pulse AI, sadakat kartı gibi modülleri tek tek eklersiniz; yalnız kullandığınız için ödersiniz.',
    free: 'Ücretsiz',
    freeBaseBusinesses: (price: string) => `1 işletme ücretsiz, ek işletme ${price}/ay`,
    modulesTitle: 'Eklenebilen modüller',
    modulesNote: 'Fiyatlar aylıktır, KDV dahildir. Eklediğiniz modül bütün işletmelerinizde açılır. Tek bir modül bile alsanız mesai takibi ek ücret olmadan yanında gelir.',
    contactLine: 'Franchise ve çok şubeli yapılar için bütün modüller, sınırsız şube. Fiyat görüşmede, şube sayınıza göre belirlenir.',
    start: 'Ücretsiz deneyin',
    perMonth: '/ay',
    perBusiness: '/ işletme / ay',
    bookMeeting: 'Görüşme planlayın',
    upTo: (n: number) => `${n} işletmeye kadar kartla ödeme`,
    unlimited: 'Sınırsız şube',
    compare: 'Tüm özellikleri karşılaştırın',
    freeAfterTrial:
      '14 gün tüm ek modüller açık. Deneme bitince ücretsiz Genel pakette devam edersiniz; istediğiniz modülü o zaman eklersiniz.',
    includedWithExtras: (n: number, max: number) => `${n} işletme dahil, en çok +${max} ek işletme`,
    everything: (name: string) => `${name} paketindeki her şey`,
    core: ['QR geri bildirim ve Google yorum sayfasına yönlendirme', 'Geri bildirim kutusu ve e-postayla yanıt'],
  },
  en: {
    title: 'Start free, add only what you use',
    lead: 'The QR feedback flow, Google links and e-mail replies are in the free General plan. Add the menu, Pulse AI, the loyalty card and other modules one by one; pay only for what you use.',
    free: 'Free',
    freeBaseBusinesses: (price: string) => `1 business free, extra business ${price}/mo`,
    modulesTitle: 'Modules you can add',
    modulesNote: 'Prices are per month, VAT included. A module you add turns on for all your businesses. Staff hours come with any module at no extra cost.',
    contactLine: 'For franchises and multi-branch groups: every module, unlimited branches. The price is agreed in a meeting, based on your branches.',
    start: 'Start free trial',
    perMonth: '/mo',
    perBusiness: '/ business / mo',
    bookMeeting: 'Book a meeting',
    upTo: (n: number) => `Up to ${n} businesses by card`,
    unlimited: 'Unlimited branches',
    compare: 'Compare all features',
    freeAfterTrial:
      'Every add-on module is on for 14 days. When the trial ends you continue on the free General plan and add the modules you want.',
    includedWithExtras: (n: number, max: number) =>
      `${n === 1 ? '1 business' : `${n} businesses`} included, up to +${max} extra`,
    everything: (name: string) => `Everything in ${name}`,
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
  // Modules sold on their own (CLAUDE.md §5.2, §15.2): only ones a plan can
  // really sell (card-paid, deciding its modules, not including it).
  const prices = plans.some((p) => p.paymentProvider === 'paynkolay')
    ? moduleAddonPrices(await getModuleAddonRows())
    : [];
  const addons = prices.filter((m) => plans.some((p) => addonPriceOn(p, m.key, prices) != null));
  const priced = plans.filter((p) => !p.contactSales);
  const contact = plans.find((p) => p.contactSales) ?? null;

  return (
    <section id="pricing" className="rt-section" aria-labelledby="home-pricing-title">
      <div className="rt-container">
        <div className="rt-section-head">
          <div className="rt-section-head__text">
            <h2 id="home-pricing-title" className="rt-t-h1">
              {copy.title}
            </h2>
            <p className="rt-t-lead">{copy.lead}</p>
          </div>
          <Link className="rt-btn rt-btn--outline" href={`${base}/pricing`}>
            {copy.compare}
          </Link>
        </div>

        <div className={`rt-price-grid${addons.length > 0 ? ' rt-price-grid--addons' : ''}`}>
          {priced.map((plan, i) => {
            const previous = i > 0 && priced[i - 1].moduleKeys.length > 0 ? priced[i - 1] : null;
            const unit = plan.extraBusiness ? (plan.tryPrices ? plan.extraBusiness.tryMonthly : plan.extraBusiness.usdMonthly) : null;
            const perBusiness = plan.maxBusinesses === 1 && unit != null && unit === effectiveMonthlyPrice(plan);
            return (
              <article key={plan.id} className="rt-price-card">
                <h3 className="rt-t-h3">{plan.name}</h3>
                <p className="rt-price-card__price">
                  {plan.freeBase ? copy.free : formatPlanPrice(plan, locale)}
                  {plan.freeBase ? null : <small>{perBusiness ? copy.perBusiness : copy.perMonth}</small>}
                </p>
                <p className="rt-price-card__meta">
                  {plan.maxBusinesses == null
                    ? copy.unlimited
                    : plan.freeBase && plan.maxBusinesses === 1 && unit != null
                      ? copy.freeBaseBusinesses(
                          formatAddonPrice({ monthlyTry: plan.extraBusiness?.tryMonthly ?? unit, monthlyUsd: plan.extraBusiness?.usdMonthly ?? null }, locale),
                        )
                      : perBusiness
                        ? copy.upTo(plan.maxBusinesses + (plan.extraBusiness?.max ?? 0))
                        : plan.extraBusiness
                          ? copy.includedWithExtras(plan.maxBusinesses, plan.extraBusiness.max)
                          : businessCountLabel(plan.maxBusinesses, locale)}
                </p>
                <ul className="rt-checklist">
                  {keyDifferences(plan, previous, locale).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
                  {copy.start}
                </Link>
              </article>
            );
          })}

          {addons.length > 0 ? (
            <div className="rt-price-addons">
              <h3 className="rt-t-h3">{copy.modulesTitle}</h3>
              <dl>
                {addons.map((m) => (
                  <div key={m.key}>
                    <dt>{moduleName(m.key, locale)}</dt>
                    <dd>
                      {formatAddonPrice(m, locale)}
                      <small>{copy.perMonth}</small>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="rt-note">{copy.modulesNote}</p>
            </div>
          ) : null}
        </div>

        {contact ? (
          <div className="rt-price-contact">
            <h3 className="rt-t-h3">{contact.name}</h3>
            <p>{copy.contactLine}</p>
            <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-btn rt-btn--solid">
              {copy.bookMeeting}
            </Link>
          </div>
        ) : null}

        <p className="rt-t-muted" style={{ marginTop: 28, maxWidth: 760 }}>
          {trialFactsLine(locale)}. {copy.freeAfterTrial}
        </p>
      </div>
    </section>
  );
}
