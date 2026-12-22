import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import PlatformLogo from '@/components/marketing/PlatformLogo';
import PlatformOrbitStage from '@/components/marketing/three/PlatformOrbitStage';
import { REVIEW_PLATFORMS, REVIEW_PLATFORM_COUNT, type ReviewPlatformGroup } from '@/components/marketing/commercial/review-platforms';
import { FEATURE_SECTION_Y, FeatureCtaSection, FeatureFaqSection, FeatureSectionHeading } from '@/components/marketing/FeaturePageLayout';
import { PhotoHero } from '@/components/marketing/ritim/blocks';
import { SceneShowcase } from '@/components/product-scenes/SceneShowcase';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';

// ISR: inherits `revalidate = 3600` from `[locale]/layout.tsx`.

const META = {
  tr: {
    title: 'Platform bağlantıları: 10 yorum platformu',
    description:
      'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare linkleri tek panelde, her gün kontrol edilir.',
  },
  en: {
    title: 'Platform links for 10 review platforms',
    description:
      'Review links for Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare in one panel, checked daily.',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/integrations', ...META[lang] });
}

const PLATFORM_NOTES: Record<'tr' | 'en', Record<string, string>> = {
  tr: {
    google: 'Google İşletme Profili yorum bağlantısı. Profilinizi adıyla arayıp seçersiniz.',
    yandex: 'Yandex Haritalar’daki işletme sayfanız.',
    foursquare: 'Foursquare’deki mekân sayfanız.',
    yemeksepeti: 'Yemeksepeti’ndeki restoran sayfanız.',
    getir: 'Getir Yemek’teki restoran sayfanız.',
    trendyol_go: 'Uber Eats Trendyol Go’daki restoran sayfanız.',
    tripadvisor: 'Restoran, otel ya da mekân sayfanız.',
    booking: 'Booking.com’daki tesis sayfanız.',
    airbnb: 'Airbnb’deki ilan sayfanız.',
    yelp: 'Yelp’teki işletme sayfanız.',
  },
  en: {
    google: 'Your Google Business Profile review link. You search for your profile by name and pick it.',
    yandex: 'Your business page on Yandex Maps.',
    foursquare: 'Your venue page on Foursquare.',
    yemeksepeti: 'Your restaurant page on Yemeksepeti.',
    getir: 'Your restaurant page on Getir Yemek.',
    trendyol_go: 'Your restaurant page on Uber Eats Trendyol Go.',
    tripadvisor: 'Your restaurant, hotel or venue page.',
    booking: 'Your property page on Booking.com.',
    airbnb: 'Your listing page on Airbnb.',
    yelp: 'Your business page on Yelp.',
  },
};

const GROUPS: Record<'tr' | 'en', { key: ReviewPlatformGroup; title: string; body: string }[]> = {
  tr: [
    { key: 'search', title: 'Arama ve harita', body: 'Müşterinin işletmenizi aradığı ve haritada bulduğu yerler.' },
    { key: 'delivery', title: 'Paket servis', body: 'Siparişi uygulamadan veren müşterilerin yorum yazdığı yerler.' },
    { key: 'travel', title: 'Seyahat ve konaklama', body: 'Misafirlerin konaklama ve gezi sonrası yorum yazdığı yerler.' },
    { key: 'international', title: 'Uluslararası', body: 'Yurt dışından gelen müşterilerin kullandığı yerler.' },
  ],
  en: [
    { key: 'search', title: 'Search and maps', body: 'Where customers search for your business and find it on a map.' },
    { key: 'delivery', title: 'Food delivery', body: 'Where customers who order through an app leave reviews.' },
    { key: 'travel', title: 'Travel and stays', body: 'Where guests review a stay or a trip.' },
    { key: 'international', title: 'International', body: 'Where visitors from abroad look for reviews.' },
  ],
};

const COPY = {
  tr: {
    title: 'Yorum platformu bağlantıları',
    lead:
      'Google, Yemeksepeti, Booking.com ve diğer platformlardaki yorum sayfalarınızın bağlantılarını tek panelde tutun. Müşteri QR kodu okuttuğunda seçtiğiniz platformun yorum bağlantısını görür; bağlantılar her gün otomatik kontrol edilir.',
    heroPrimary: 'Ücretsiz deneyin',
    heroSecondary: 'Nasıl çalışır',
    platformsTitle: `${REVIEW_PLATFORM_COUNT} yorum platformu, dört grupta`,
    platformsLead:
      'Buaze bu platformlardaki yorum sayfanızın bağlantısını tutar. Yorumlar platformun kendisinde yazılır ve orada kalır. Google her pakette vardır; diğer dokuzu denemede açıktır, sonra Genel pakete aylık ücretli modül olarak eklenir.',
    modelTitle: 'Bağlantılar nasıl çalışır',
    modelLead: 'Buaze bu platformlardan yorum çekmez; doğru yorum sayfasının adresini tutar ve bağlantının çalışıp çalışmadığını izler.',
    model: [
      {
        title: 'Kaydederken kontrol',
        body: 'Bağlantıyı kaydettiğinizde adresin doğru platforma ait olduğu kontrol edilir. Çoğu platformda ana sayfa gibi, yorum sayfası olmayan bir adres girerseniz uyarı da görürsünüz.',
      },
      {
        title: 'Her QR koda bir platform',
        body: 'Varsayılan platformunuzu seçersiniz; isterseniz her QR kodu ayrı bir platforma sabitlersiniz. Belirlediğiniz eşik ve üzerinde puan veren müşteri için bu platformun yorum sayfası açılır; eşiğin altında puan veren müşteri aynı bağlantıyı geri bildirim formunun altında görür.',
      },
      {
        title: 'Her gün otomatik kontrol',
        body: 'Bağlantılar her gün otomatik test edilir. Son 24 saatte açılmayan bir bağlantı müşteri akışında atlanır ve sıradaki uygun platform kullanılır. Panelden istediğiniz an tek tek ya da hepsini test edebilirsiniz.',
      },
      {
        title: 'Yorumlar platformda kalır',
        body: 'Buaze diğer platformlardaki yorumları içeri aktarmaz. Google için profil puanınızı, yorum sayınızı ve Google’ın gösterdiği en fazla 5 yorumu panelde görürsünüz; bunun için Google hesabıyla giriş gerekmez.',
      },
    ],
    socialTitle: 'Sosyal medya ve iletişim bağlantıları',
    socialLead: 'Yorum platformlarının yanında Instagram, Facebook, WhatsApp, web sitesi ve rezervasyon bağlantılarınızı da işletme ayarlarınızda tutabilirsiniz. Bunlardan yalnızca WhatsApp, siz açarsanız müşteri akışında görünür.',
    social: [
      { key: 'instagram', title: 'Instagram', body: 'Profil bağlantınız.' },
      { key: 'facebook', title: 'Facebook', body: 'Sayfa bağlantınız.' },
      {
        key: 'whatsapp',
        title: 'WhatsApp',
        body: 'İsterseniz eşiğin altında puan veren müşteri, teşekkür ekranından size WhatsApp’tan yazabilir.',
      },
      { key: 'web', title: 'Web sitesi ve rezervasyon', body: 'Web sitenizin ve rezervasyon sayfanızın adresi.' },
    ],
    socialNote:
      'Birden çok işletmeniz varsa Instagram, Facebook ve WhatsApp bağlantısını diğer işletmelerinize tek seferde uygulayabilirsiniz.',
    faqTitle: 'Platform bağlantıları hakkında',
    faqs: [
      {
        q: 'Buaze yorumları platformlardan çekiyor mu?',
        a: 'Hayır. Buaze diğer platformlardaki yorumları içeri aktarmaz ve onlara yanıt vermez; yalnızca yorum sayfanızın bağlantısını tutar. Google için profil puanınızı, yorum sayınızı ve Google’ın gösterdiği en fazla 5 yorumu panelde görebilirsiniz.',
      },
      {
        q: 'Google yorumlarına panelden yanıt verebilir miyim?',
        a: 'Bu özellik Google’ın erişim onayına bağlıdır ve şu an genel kullanımda değildir. Google yorumlarına Google İşletme Profili üzerinden yanıt vermeye devam edersiniz.',
      },
      {
        q: 'Hangi platformları eklemeliyim?',
        a: 'Müşterilerinizin gerçekten kullandığı platformları ekleyin. Panel sektörünüze uygun platformları listeler; örneğin restoranlarda Google, Yemeksepeti ve Getir, otellerde Google, Tripadvisor ve Booking.com öne çıkar.',
      },
      {
        q: 'Bir bağlantı bozulursa ne olur?',
        a: 'Bağlantılar her gün otomatik test edilir. Son 24 saatte açılmayan bir bağlantı müşteri akışında atlanır ve sıradaki uygun platform kullanılır. Panelde bağlantının durumunu görür, düzelttikten sonra yeniden test edersiniz.',
      },
      {
        q: 'Listede olmayan bir platformu kullanıyorum, ne yapmalıyım?',
        a: 'Bağlantısını “Diğer” alanına kaydedebilirsiniz; ancak bu bağlantı QR akışında kullanılmaz. Hangi platforma ihtiyacınız olduğunu bize yazın.',
      },
    ],
    ctaTitle: 'Yorum bağlantılarınızı tek panelde toplayın',
    itemListName: 'Buaze’nin desteklediği yorum platformları',
    crumb: 'Platform bağlantıları',
  },
  en: {
    title: 'Review platform links',
    lead:
      'Keep the links to your review pages on Google, Yemeksepeti, Booking.com and other platforms in one panel. When customers scan your QR code, they see the review link for the platform you chose, and every link is checked automatically each day.',
    heroPrimary: 'Start free trial',
    heroSecondary: 'How it works',
    platformsTitle: `${REVIEW_PLATFORM_COUNT} review platforms in four groups`,
    platformsLead:
      'Buaze keeps the link to your review page on these platforms. Reviews are written on the platform itself and stay there. Google is in every plan; the other nine are on during the trial and are a monthly module on the General plan after it.',
    modelTitle: 'How platform links work',
    modelLead: 'Buaze does not pull reviews from these platforms; it keeps the address of the right review page and checks that the link still works.',
    model: [
      {
        title: 'Checked when you save',
        body: 'When you save a link, Buaze checks that the address belongs to the right platform. On most platforms you also see a warning if you enter something that is not a review page, such as a home page.',
      },
      {
        title: 'One platform per QR code',
        body: 'You choose a default platform and, if you like, pin each QR code to a different one. For a customer who rates at or above your threshold, that platform’s review page opens; a customer who rates below it sees the same link under the feedback form.',
      },
      {
        title: 'Checked every day',
        body: 'Links are tested automatically every day. A link that failed in the last 24 hours is skipped in the customer flow and the next suitable platform is used. You can also test one link or all of them from the panel at any time.',
      },
      {
        title: 'Reviews stay on the platform',
        body: 'Buaze does not import reviews from other platforms. For Google, the panel shows your profile rating, review count and up to 5 reviews that Google returns; no Google sign-in is needed.',
      },
    ],
    socialTitle: 'Social media and contact links',
    socialLead: 'Next to your review platforms, you can keep your Instagram, Facebook, WhatsApp, website and booking links in your business settings. Of these, only WhatsApp appears in the customer flow, and only if you switch it on.',
    social: [
      { key: 'instagram', title: 'Instagram', body: 'Your profile link.' },
      { key: 'facebook', title: 'Facebook', body: 'Your page link.' },
      {
        key: 'whatsapp',
        title: 'WhatsApp',
        body: 'If you switch it on, a customer who rates below your threshold can message you on WhatsApp from the thank-you screen.',
      },
      { key: 'web', title: 'Website and booking', body: 'The address of your website and your booking page.' },
    ],
    socialNote:
      'If you run several businesses, you can apply an Instagram, Facebook or WhatsApp link to your other businesses in one go.',
    faqTitle: 'About platform links',
    faqs: [
      {
        q: 'Does Buaze pull reviews from these platforms?',
        a: 'No. Buaze does not import or reply to reviews on other platforms; it only keeps the link to your review page. For Google, the panel shows your profile rating, review count and up to 5 reviews that Google returns.',
      },
      {
        q: 'Can I answer Google reviews without leaving Buaze?',
        a: 'This depends on access approval from Google and is not generally available yet. You keep replying to Google reviews in your Google Business Profile.',
      },
      {
        q: 'Which platforms should I add?',
        a: 'Add the platforms your customers actually use. The panel lists the platforms that suit your sector; for example, Google, Yemeksepeti and Getir come first for restaurants, and Google, Tripadvisor and Booking.com for hotels.',
      },
      {
        q: 'What happens if a link breaks?',
        a: 'Links are tested automatically every day. A link that failed in the last 24 hours is skipped in the customer flow and the next suitable platform is used. The panel shows the link’s status, and you test it again after fixing it.',
      },
      {
        q: 'I use a platform that is not on the list. What can I do?',
        a: 'You can save its link in the “Other” field, but that link is not used in the QR flow. Tell us which platform you need.',
      },
    ],
    ctaTitle: 'Keep your review links in one panel',
    itemListName: 'Review platforms supported by Buaze',
    crumb: 'Platform links',
  },
} as const;

export default async function IntegrationsPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const locale = (await params).locale === 'en' ? 'en' : 'tr';
  const base = `/${locale}`;
  const copy = COPY[locale];
  const notes = PLATFORM_NOTES[locale];
  const listId = `${pageUrl(locale, '/integrations')}#platforms`;

  const jsonLd = buildPageGraph({
    locale,
    path: '/integrations',
    name: copy.title,
    description: META[locale].description,
    photo: 'cok-platform',
    crumbs: [{ name: copy.crumb }],
    faqs: copy.faqs,
    mainEntityId: listId,
    nodes: [
      {
        '@type': 'ItemList',
        '@id': listId,
        name: copy.itemListName,
        numberOfItems: REVIEW_PLATFORM_COUNT,
        itemListElement: REVIEW_PLATFORMS.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name })),
      },
    ],
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PhotoHero locale={locale} crumbs={[{ label: copy.crumb }]} title={copy.title} lead={copy.lead} photo="cok-platform" titleId="int-title">
          <div className="rt-btn-group">
            <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
              {copy.heroPrimary}
            </Link>
            <Link href={`${base}/how-it-works`} className="rt-btn rt-btn--outline">
              {copy.heroSecondary}
            </Link>
          </div>
        </PhotoHero>

        {/* The platforms, grouped */}
        <section aria-labelledby="int-platforms-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container">
            <FeatureSectionHeading id="int-platforms-title" title={copy.platformsTitle} lead={copy.platformsLead} />
            <div className="mt-12 lg:mt-16">
              {GROUPS[locale].map((group) => (
                <div key={group.key} className="grid gap-6 border-t border-[var(--rt-ink-900)] py-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16 lg:py-10">
                  <div>
                    <h3 className="rt-t-h3">{group.title}</h3>
                    <p className="rt-t-muted mt-2">{group.body}</p>
                  </div>
                  <ul className="rt-logo-list rt-logo-list--notes -mt-5">
                    {REVIEW_PLATFORMS.filter((p) => p.group === group.key).map((p, i) => (
                      <li key={p.key} className={i < 1 ? 'border-t-0' : i < 2 ? 'md:border-t-0' : undefined}>
                        <PlatformLogo id={p.logo} size={40} rounded={11} className="shrink-0" />
                        <span>
                          {p.name}
                          <small>{notes[p.key]}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How the links work, next to the 3D platform orbit (CLAUDE.md §50) */}
        <section aria-labelledby="int-model-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <div className="rt-panel">
              <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-20">
                <div>
                  <FeatureSectionHeading id="int-model-title" title={copy.modelTitle} lead={copy.modelLead} />
                  <ul className="rt-rows rt-rows--stack mt-10">
                    {copy.model.map((item) => (
                      <li key={item.title}>
                        <h3>{item.title}</h3>
                        <p>{item.body}</p>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="hidden self-center lg:block">
                  <PlatformOrbitStage
                    locale={locale}
                    theme="light"
                    media="(min-width: 1024px) and (pointer: fine)"
                    afterLoad
                    className="mx-auto max-w-[480px]"
                    id="bz-integrations-orbit"
                  />
                </div>
              </div>
            </div>
            <div className="mt-16 lg:mt-24">
              <SceneShowcase lang={locale} items={[{ figure: 'platform-links' }]} />
            </div>
          </div>
        </section>

        {/* Social and contact links */}
        <section aria-labelledby="int-social-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="int-social-title" title={copy.socialTitle} lead={copy.socialLead} />
            <ul className="rt-ruled rt-ruled--2 mt-12 lg:mt-16">
              {copy.social.map((item) => (
                <li key={item.key}>
                  <h3 className="flex items-center gap-3">
                    {item.key === 'web' ? null : <PlatformLogo id={item.key} size={30} rounded={8} />}
                    {item.title}
                  </h3>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
            <p className="rt-t-muted max-w-[760px]">{copy.socialNote}</p>
          </div>
        </section>

        <FeatureFaqSection locale={locale} title={copy.faqTitle} items={copy.faqs} />

        <div className="h-10 lg:h-16" />
        <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
