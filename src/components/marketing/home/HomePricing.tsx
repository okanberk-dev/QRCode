import Link from 'next/link';
import { getActivePlans } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';
import { formatMonthlyPrice, formatPlanPrice } from '@/lib/plan-offer';
import { trialFactsLine } from '@/lib/company-constants';

/**
 * Homepage pricing teaser (server component): one card per plan you can buy by
 * card and one row for the contact-sales plan (Franchise: no price, a
 * meeting). Names, prices and the first bullets come from the SubscriptionPlan
 * table (the same getActivePlans the /pricing page uses, so they never
 * differ). Renders nothing when there are no plans.
 */

type Locale = 'tr' | 'en';

const BULLETS = 4;

const COPY = {
  tr: {
    title: 'Menü, mesai takibi ve yorumlar tek pakette',
    lead: 'Premium paketindeki her şeyi 14 gün deneyin, sonra işletmenize uyan paketi seçin.',
    recommended: 'Denemedeki her şey açık kalır',
    start: 'Ücretsiz deneyin',
    perMonth: '/ay, KDV dahil',
    extra: (price: string) => `1 işletme için. Her ek işletme ${price}/ay.`,
    bookMeeting: 'Görüşme planlayın',
    compare: 'Paketleri karşılaştırın',
    after: 'Ödeme yapmazsanız hesabınız kapanmaz, ücretsiz kullanımla devam eder.',
  },
  en: {
    title: 'Menu, staff hours and reviews in one plan',
    lead: 'Try everything in Premium for 14 days, then pick the plan that fits your business.',
    recommended: 'Everything from your trial stays on',
    start: 'Start free trial',
    perMonth: '/mo',
    extra: (price: string) => `For one business. Each further one is ${price}/mo.`,
    bookMeeting: 'Book a meeting',
    compare: 'Compare plans',
    after: 'Your account is not closed if you do not pay; it continues with free use. Cards are charged in Turkish lira.',
  },
} as const;

export default async function HomePricing({ locale }: { locale: Locale }) {
  const plans = await getActivePlans(locale);
  if (plans.length === 0) return null;
  const copy = COPY[locale];
  const base = `/${locale}`;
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

        <div className="rt-plans" data-cols={priced.length}>
          {priced.map((plan) => {
            const offer = plan.extraBusiness;
            return (
              <article key={plan.id} className="rt-price-card" data-on={plan.isFeatured || undefined}>
                <div className="rt-plan__name">
                  <h3 className="rt-t-h3">{plan.name}</h3>
                  {plan.isFeatured ? <p className="rt-plan__tag">{copy.recommended}</p> : null}
                </div>
                <p className="rt-price-card__price">
                  {formatPlanPrice(plan, locale)}
                  <small>{copy.perMonth}</small>
                </p>
                {offer?.tryMonthly != null ? (
                  <p className="rt-price-card__meta">
                    {copy.extra(formatMonthlyPrice({ monthlyTry: offer.tryMonthly, monthlyUsd: offer.usdMonthly }, locale))}
                  </p>
                ) : null}
                <ul className="rt-checklist">
                  {plan.features.slice(0, BULLETS).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <Link
                  href={`${base}/auth/register`}
                  rel="nofollow"
                  className={`rt-btn ${plan.isFeatured ? 'rt-btn--primary' : 'rt-btn--solid'}`}
                >
                  {copy.start}
                </Link>
              </article>
            );
          })}
        </div>

        {contact ? (
          <div className="rt-price-contact">
            <h3 className="rt-t-h3">{contact.name}</h3>
            <p>{contact.description}</p>
            <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-btn rt-btn--outline">
              {copy.bookMeeting}
            </Link>
          </div>
        ) : null}

        <p className="rt-t-muted" style={{ marginTop: 28, maxWidth: 760 }}>
          {trialFactsLine(locale)}. {copy.after}
        </p>
      </div>
    </section>
  );
}
