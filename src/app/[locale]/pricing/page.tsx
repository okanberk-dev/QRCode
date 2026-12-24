import type { Metadata } from 'next';
import PaymentResultNotice from '@/components/marketing/PaymentResultNotice';
import Link from 'next/link';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata, pageUrl } from '@/lib/seo/page';
import { ORGANIZATION_ID, TRIAL_FACTS } from '@/lib/company-constants';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import PricingPlans from '@/components/marketing/PricingPlans';
import PlanComparisonTable from '@/components/marketing/PlanComparisonTable';
import { FeatureCtaSection, FeatureFaqSection } from '@/components/marketing/FeaturePageLayout';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { REVIEW_PLATFORM_COUNT } from '@/components/marketing/commercial/review-platforms';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { businessLimitsSentence } from '@/lib/plan-catalog';
import { FREE_TIER, afterLapseSentence } from '@/lib/free-tier';
import { cheapestPlanFor, effectiveMonthlyPrice, formatMonthlyPrice, formatPlanPrice } from '@/lib/plan-offer';
import type { Locale } from '@/lib/translations';

// ISR: inherits `revalidate = 3600` from `[locale]/layout.tsx`; admin plan
// saves call revalidatePricing() so price edits show up immediately.
//
// Order: the two packages and Franchise, what stays without a payment, the
// comparison table, short questions. Every amount comes from the plan rows.

const PATH = '/pricing';

const META = {
  tr: {
    title: 'Fiyatlandırma: menü, mesai takibi ve yorumlar',
    description:
      'Buaze’nin iki paketi var. Standart: QR menü, mesai takibi ve yorumlar. Premium: sadakat kartı ve yapay zekâ da içinde. Kart vermeden 14 gün deneyin.',
  },
  en: {
    title: 'Pricing: menu, staff hours and reviews in one plan',
    description:
      'Buaze has two plans. Standard: QR menu, staff hours and reviews. Premium: the loyalty card and AI too. Try everything for 14 days, no card needed.',
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: PATH, ...META[lang] });
}

const COPY = {
  tr: {
    crumb: 'Fiyatlandırma',
    title: 'Fiyatlar: menü, mesai takibi ve yorumlar tek pakette',
    lead: 'Premium paketindeki her şeyi 14 gün, kart bilgisi vermeden deneyin. Sonra işletmenize uyan paketi seçin.',
    from: (price: string) => ` Paketler ayda ${price} ile başlar, KDV dahildir.`,
    empty: {
      title: 'Paketler şu anda güncelleniyor',
      body: 'Güncel fiyatları kısa süre içinde burada göreceksiniz. Bu arada 14 günlük ücretsiz denemeyi başlatabilir ya da fiyatlar için bize yazabilirsiniz.',
      trial: '14 gün ücretsiz deneyin',
      contact: 'Bize yazın',
    },
    free: { title: 'Ödeme yapmazsanız ne olur?', more: 'Açık kalanların listesi aşağıdaki tablonun son sütununda.' },
    faq: {
      title: 'Fiyatlandırma hakkında sorular',
      related: 'İlgili belgeler',
      refund: 'İade ve İptal Politikası',
      dpa: 'Veri İşleyici Sözleşmesi',
      privacy: 'Gizlilik Politikası',
      privacyHref: '/gizlilik',
    },
    ctaTitle: 'Önce 14 gün ücretsiz deneyin',
  },
  en: {
    crumb: 'Pricing',
    title: 'Pricing: menu, staff hours and reviews in one plan',
    lead: 'Try everything in Premium for 14 days, no card needed. Then pick the plan that fits your business.',
    from: (price: string) => ` Plans start at ${price} a month.`,
    empty: {
      title: 'Plans are being updated',
      body: 'Current prices will be back here shortly. In the meantime you can start the 14-day free trial or ask us about pricing.',
      trial: 'Start 14-day free trial',
      contact: 'Contact us',
    },
    free: { title: 'What happens if you do not pay?', more: 'The last column of the table below lists what stays on.' },
    faq: {
      title: 'Questions about pricing',
      related: 'Related documents',
      refund: 'Refund and Cancellation Policy',
      dpa: 'Data Processing Agreement',
      privacy: 'Privacy Policy',
      privacyHref: '/privacy',
    },
    ctaTitle: 'Try it free for 14 days first',
  },
} as const;

/** The visible questions; the FAQPage JSON-LD uses the same strings. */
function buildFaqs(locale: 'tr' | 'en', plans: PublicPlan[]): { q: string; a: string }[] {
  const offer = cheapestPlanFor(plans, {})?.extraBusiness;
  const extraPrice =
    offer?.tryMonthly != null
      ? formatMonthlyPrice({ monthlyTry: offer.tryMonthly, monthlyUsd: offer.usdMonthly }, locale)
      : null;
  const businesses = businessLimitsSentence(locale, extraPrice);
  if (locale === 'tr') {
    return [
      {
        q: 'Deneme için kredi kartı gerekiyor mu?',
        a: 'Hayır. Hesabınızı açtığınızda 14 günlük ücretsiz deneme başlar ve kart bilgisi istenmez. Deneme boyunca Premium paketindeki her şey açıktır.',
      },
      {
        q: 'Standart ile Premium arasındaki fark ne?',
        a: `Standart’ta dijital QR menü, mesai takibi, müşteri anketleri, ${REVIEW_PLATFORM_COUNT} yorum platformu ve QR ile geri bildirimin tamamı vardır. Premium bunlara sadakat kartını, Pulse AI yanıt taslaklarını ve yapay zekâ analitiğini ekler. Bu üçünü kullanmayacaksanız Standart yeter.`,
      },
      {
        q: 'Tek bir özelliği ayrı alabilir miyim?',
        a: 'Hayır, özellikler paketle gelir. Yalnız menüyü ya da mesai takibini kullanacaksanız Standart, sadakat kartını istiyorsanız Premium gerekir.',
      },
      {
        q: 'Birden çok işletmem varsa ne öderim?',
        a: `Paketiniz hesabınızdaki bütün işletmeleri kapsar. ${businesses} İşletme sayısını paket kartında seçtiğinizde toplam tutarı görürsünüz.`,
      },
      {
        q: 'Mesai takibinde personel başına ücret var mı?',
        a: 'Hayır. Mesai takibi her pakette vardır; kaç personel eklediğiniz fiyatı değiştirmez.',
      },
      {
        q: 'Ödemeyi nasıl yapıyorum?',
        a: 'Kartla, Türk lirası olarak, PayNKolay’ın güvenli sayfasında (3D Secure). Kart bilgileriniz Buaze’ye ulaşmaz. Fiyatlara KDV dahildir ve faturanızı panelde görürsünüz.',
      },
      {
        q: 'Yıllık ödersem ne değişir?',
        a: 'Paketi 12 ay kullanır, 10 ayın fiyatını ödersiniz. Ek işletmelerde de aynıdır.',
      },
      {
        q: 'Dönem ortasında paket değiştirirsem ne olur?',
        a: 'Kullanmadığınız günlerin değeri yeni döneme ek gün olarak eklenir (en çok 365 gün). Standart’tan Premium’a geçerken ya da işletme eklerken ödediğiniz günler kaybolmaz.',
      },
      {
        q: 'Aboneliğimi nasıl bitiririm?',
        a: 'Kartınızdan otomatik çekim yapılmadığı için iptal etmeniz gerekmez. Dönemi uzatmazsanız hesabınız ücretsiz kullanımla devam eder ve verileriniz silinmez. İade koşulları İade ve İptal Politikası’ndadır.',
      },
      {
        q: 'Franchise fiyatı nasıl belirlenir?',
        a: 'Görüşmede, şube sayınıza göre. Franchise paketi bütün özellikleri, sınırsız şubeyi, kurulumda birebir desteği ve Google erişimi açıldığında Google yorumlarına panelden yanıtı kapsar.',
      },
    ];
  }
  return [
    {
      q: 'Do I need a credit card for the trial?',
      a: 'No. Your 14-day free trial starts when you create your account, and no card details are needed. Everything in Premium is on during the trial.',
    },
    {
      q: 'What is the difference between Standard and Premium?',
      a: `Standard has the digital QR menu, staff hours, customer surveys, ${REVIEW_PLATFORM_COUNT} review platforms and all of the QR feedback features. Premium adds the loyalty card, Pulse AI reply drafts and AI analytics. If you will not use those three, Standard is enough.`,
    },
    {
      q: 'Can I buy a single feature?',
      a: 'No, features come with a plan. If you only want the menu or staff hours, you need Standard; for the loyalty card you need Premium.',
    },
    {
      q: 'What do I pay if I have more than one business?',
      a: `Your plan covers every business in your account. ${businesses} Pick the number of businesses on the plan card to see the total.`,
    },
    {
      q: 'Is there a fee per employee for staff hours?',
      a: 'No. Staff hours are in every plan, and the number of people you add does not change the price.',
    },
    {
      q: 'How do I pay?',
      a: 'By card, in Turkish lira, on PayNKolay’s secure page (3D Secure). Your card details never reach Buaze. The dollar prices on this page are for reference; the lira amount next to them includes VAT and is what your card is charged.',
    },
    {
      q: 'What changes if I pay yearly?',
      a: 'You use the plan for 12 months and pay for 10. The same goes for extra businesses.',
    },
    {
      q: 'What happens if I change plans in the middle of a period?',
      a: 'The value of the days you have not used is added to the new period as extra days (up to 365). You do not lose paid days when you move from Standard to Premium or add a business.',
    },
    {
      q: 'How do I end my subscription?',
      a: 'Your card is never charged automatically, so there is nothing to cancel. If you do not extend the period, your account continues with free use and your data is not deleted. Refund terms are in the Refund and Cancellation Policy.',
    },
    {
      q: 'How is the Franchise price set?',
      a: 'In a meeting, based on your branches. The Franchise plan includes every feature, unlimited branches, one-to-one onboarding and, once Google opens access, replying to Google reviews from the panel.',
    },
  ];
}

/**
 * One schema.org Offer per priced plan, in the currency the page shows: lira
 * with VAT on the Turkish page, USD on the English one. No AggregateRating (§51).
 */
function buildOffers(plans: PublicPlan[], url: string) {
  return plans
    // Franchise has no list price.
    .filter((p) => effectiveMonthlyPrice(p) > 0)
    .map((p) => {
      const price = effectiveMonthlyPrice(p);
      const priceCurrency = p.tryPrices ? 'TRY' : 'USD';
      return {
        '@type': 'Offer',
        name: p.name,
        description: p.description,
        price,
        priceCurrency,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price,
          priceCurrency,
          billingDuration: 'P1M',
          ...(p.tryPrices ? { valueAddedTaxIncluded: true } : {}),
        },
        url,
        availability: 'https://schema.org/InStock',
      };
    });
}

/** What an account keeps without a payment (src/lib/free-tier.ts), as a free offer. */
function buildFreeOffer(url: string, locale: 'tr' | 'en') {
  const en = locale === 'en';
  return {
    '@type': 'Offer',
    name: en ? FREE_TIER.nameEn : FREE_TIER.nameTr,
    description: (en ? FREE_TIER.featuresEn : FREE_TIER.featuresTr).join('. '),
    price: 0,
    priceCurrency: en ? 'USD' : 'TRY',
    url,
    availability: 'https://schema.org/InStock',
  };
}

export default async function PricingPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale: rawLocale } = await params;
  const locale: 'tr' | 'en' = rawLocale === 'en' ? 'en' : 'tr';
  const base = `/${locale}`;

  // Plans come from the SubscriptionPlan table (admin /admin/plans). A DB
  // error is NOT swallowed: during ISR regeneration Next keeps serving the
  // last good page instead of caching an empty one for an hour.
  const plans = await getActivePlans(locale);
  // The English page shows USD and, next to it, the lira the card is charged.
  const lira =
    locale === 'en'
      ? Object.fromEntries(
          (await getActivePlans('tr')).flatMap((p) =>
            p.tryPrices ? [[p.id, { monthly: p.tryPrices.monthly, yearlyTotal: p.tryPrices.yearlyTotal }]] : [],
          ),
        )
      : undefined;
  const copy = COPY[locale];
  const first = cheapestPlanFor(plans, {});
  // Written for more than one business, so it also says that a new one needs a plan.
  const freeAnswer = afterLapseSentence(2, locale);
  const faqs = buildFaqs(locale, plans);

  const url = pageUrl(locale, PATH);
  const jsonLd = buildPageGraph({
    locale,
    path: PATH,
    name: copy.title,
    description: META[locale].description,
    crumbs: [{ name: copy.crumb }],
    faqs: [{ q: copy.free.title, a: freeAnswer }, ...faqs],
    mainEntityId: `${url}#service`,
    nodes: [
      {
        '@type': 'Service',
        '@id': `${url}#service`,
        name: 'Buaze',
        serviceType:
          locale === 'tr'
            ? 'Müşteri geri bildirimi ve yorum yönetimi yazılımı'
            : 'Customer feedback and review management software',
        provider: { '@id': ORGANIZATION_ID },
        url,
        offers: [...buildOffers(plans, `${url}#plans`), buildFreeOffer(url, locale)],
      },
    ],
  });

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PaymentResultNotice locale={locale} />
        <PageHead
          locale={locale}
          crumbs={[{ label: copy.crumb }]}
          title={copy.title}
          lead={`${copy.lead}${first ? copy.from(formatPlanPrice(first, locale)) : ''}`}
          facts={TRIAL_FACTS[locale]}
          titleId="pricing-title"
        />

        <section id="plans" aria-labelledby={plans.length > 0 ? 'plans-title' : 'plans-empty-title'}>
          <div className="rt-container">
            {plans.length > 0 ? (
              <PricingPlans locale={locale} plans={plans} lira={lira} />
            ) : (
              <div className="rt-form max-w-[760px]">
                <h2 id="plans-empty-title" className="rt-t-h2">
                  {copy.empty.title}
                </h2>
                <p className="rt-t-lead">{copy.empty.body}</p>
                <div className="rt-btn-group">
                  <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
                    {copy.empty.trial}
                  </Link>
                  <Link href={`${base}/contact`} className="rt-btn rt-btn--outline">
                    {copy.empty.contact}
                  </Link>
                </div>
              </div>
            )}
          </div>
        </section>

        <section id="free" aria-labelledby="pricing-free-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container rt-answer">
            <h2 id="pricing-free-title" className="rt-t-h2">
              {copy.free.title}
            </h2>
            <p className="rt-answer__short">
              {freeAnswer} {copy.free.more}
            </p>
          </div>
        </section>

        <PlanComparisonTable locale={locale} plans={plans} />

        <FeatureFaqSection
          locale={locale}
          title={copy.faq.title}
          items={faqs}
          aside={
            <p className="rt-t-sm rt-t-muted">
              {copy.faq.related}:{' '}
              <Link href={`${base}/iade-iptal-politikasi`} className="rt-link">
                {copy.faq.refund}
              </Link>
              {', '}
              <Link href={`${base}/veri-isleyici-sozlesmesi`} className="rt-link">
                {copy.faq.dpa}
              </Link>
              {', '}
              <Link href={`${base}${copy.faq.privacyHref}`} className="rt-link">
                {copy.faq.privacy}
              </Link>
            </p>
          }
        />

        <div className="h-10 lg:h-16" />
        <FeatureCtaSection locale={locale} title={copy.ctaTitle} pricingLink={false} />
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
