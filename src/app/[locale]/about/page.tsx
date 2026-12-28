import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { ClosingPanel, PhotoHero, PulseSteps } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { getCompanyFacts, ORGANIZATION_ID, SUPPORT_HOURS } from '@/lib/company-facts';
import type { Locale } from '@/lib/translations';

/**
 * /about — what Buaze is and how it behaves, in facts the product proves
 * today. No named team members until real people consent to being listed
 * (spec D3). Company facts (legal name, address, support e-mail) come from
 * getCompanyFacts() so they match the footer and the Organization JSON-LD,
 * which the locale layout emits — this page only references it by @id.
 * ISR (1 day); nothing here reads headers()/cookies()/searchParams.
 */

export const revalidate = 86400;

type Lang = 'tr' | 'en';

const META = {
  tr: {
    title: 'Hakkımızda: QR ile geri bildirim ve yorum toplama',
    description:
      'Buaze, işletmelerin QR kodla müşteri geri bildirimi topladığı ve müşterilerini Google dahil 10 platformdaki yorum sayfalarına yönlendirdiği yazılımdır.',
  },
  en: {
    title: 'About us: QR feedback and review collection',
    description:
      'Buaze is software that helps businesses collect customer feedback with QR codes and send customers to their review pages on Google and nine other platforms.',
  },
} as const;

const COPY = {
  tr: {
    crumb: 'Hakkımızda',
    h1: 'Buaze hakkında',
    lead: 'Buaze, işletmelerin müşteri geri bildirimini QR kodla topladığı ve müşterilerini Google gibi platformlardaki yorum sayfalarına yönlendirdiği bir yazılımdır. Restoranlar, oteller, klinikler, mağazalar ve hizmet işletmeleri için geliştirildi.',
    lead2: "2026'da İstanbul'da kurulduk. Ürün Türkçe ve İngilizce kullanılabilir: panel, müşteri formu ve e-postalar iki dilde de hazır.",
    factsTitle: 'Kısaca Buaze',
    facts: {
      founded: 'Kuruluş',
      based: 'Merkez',
      legalName: 'Ticari unvan',
      mersis: 'MERSİS no',
      tax: 'Vergi dairesi / no',
      product: 'Ürün',
      productValue: 'QR ile geri bildirim ve yorum bağlantıları (SaaS)',
      languages: 'Diller',
      languagesValue: 'Türkçe, İngilizce',
      contact: 'İletişim',
      careers: 'Kariyer',
      careersValue: 'Şu anda açık pozisyon yok. Genel başvurunuzu özgeçmişinizle destek adresine gönderebilirsiniz.',
    },
    flow: {
      title: 'Müşteri puan verir, akış eşiğinize göre ilerler',
      lead: 'Her müşteri herkese açık yorum bağlantısını görür; eşiğin altındaki puanlarda önce size yazabilir.',
      steps: [
        { title: 'QR kodu okutur ve puan verir', body: '1 ile 5 yıldız arasında bir puan seçer. Uygulama indirmesi ya da hesap açması gerekmez.' },
        { title: 'Eşik ve üzeri: yorum sayfası açılır', body: 'Müşteri, seçtiğiniz platformun (örneğin Google) yorum sayfasına geçer.' },
        { title: 'Eşiğin altı: önce size yazabilir', body: 'Özel geri bildirim formu açılır; herkese açık yorum bağlantısı aynı ekranda görünür.' },
      ],
      note: 'Eşiği panelden 4 ya da 5 yıldız olarak siz seçersiniz; varsayılan değer 5 yıldızdır.',
    },
    product: {
      title: 'Panelde neler var',
      lead: 'Geri bildirimi toplamaktan yanıtlamaya kadar her adım aynı hesapta.',
      cards: [
        {
          title: 'Yorum bağlantıları',
          body: 'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare olmak üzere 10 platformun yorum bağlantısını tek panelde yönetirsiniz. Bağlantılar her gün otomatik olarak kontrol edilir.',
          link: { path: '/integrations', label: 'Platform bağlantıları' },
        },
        {
          title: 'Geri bildirim ve yanıt',
          body: 'QR koddan gelen geri bildirimler tek gelen kutusunda toplanır; 1–3 yıldızlık her yeni geri bildirimde e-posta uyarısı alırsınız. Pulse AI yanıt taslağı hazırlar, siz düzenleyip onaylarsınız.',
          link: { path: '/features/review-management', label: 'Yorum yönetimi' },
        },
        {
          title: 'Menü, anket ve denetim',
          body: 'Aynı hesapta hazır tasarımlı QR menü, 8 hazır şablonla başlayabileceğiniz kısa anketler ve hijyen ya da vardiya kontrol listeleri için Denetim Merkezi bulunur.',
          link: { path: '/features', label: 'Tüm özellikler' },
        },
        {
          title: 'Ekip ve birden çok işletme',
          body: 'Ekip arkadaşlarınızı yönetici, personel veya görüntüleyici rolüyle davet edersiniz. Birden çok işletmeyi tek hesaptan yönetir, aralarında hızlıca geçiş yaparsınız.',
          link: null,
        },
      ],
    },
    principles: {
      title: 'Yorumlara ve müşteri verisine nasıl yaklaşıyoruz',
      lead: 'Aşağıdakiler bir vaat değil, ürünün bugün nasıl çalıştığının açıklaması.',
      items: [
        {
          title: 'Yorumlara dokunmayız',
          body: 'Buaze yorum silmez, gizlemez veya değiştirmez. Sahte yorum yazmaz ve yazdırmaz.',
        },
        {
          title: 'Yorum için ödül yok',
          body: 'Buaze yorum karşılığında indirim, hediye veya ödül sunmaz. Panelden gönderilen yanıtlarda yorum karşılığı ödül teklif eden ya da yorumun değiştirilmesini isteyen ifadeler engellenir.',
        },
        {
          title: 'Son söz sizde',
          body: 'Pulse AI geri bildirime yanıt taslağı hazırlar; taslak siz göndermeden gitmez. Google yorumlarına otomatik yanıt yalnız siz açarsanız çalışır.',
        },
        {
          title: 'Veriyi açıkça işleriz',
          body: "Müşteri formunda KVKK aydınlatma onayı alınır. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında kampanya izni ayrı ve işaretsiz bir kutudur. IP adresleri 90 gün sonra anonimleştirilir. Veritabanı AB'de (Frankfurt) çalışır; bazı alt işleyiciler ABD'dedir ve Veri İşleyici Sözleşmesi'nde listelenir. Pulse AI taslakları için geri bildirim metni yapay zekâ sağlayıcısına (Anthropic, yedek olarak OpenAI) gönderilir.",
        },
      ],
      links: [
        { path: '/google-compliance', label: 'Google yorum kuralları ve Buaze' },
        { path: '/kvkk', label: 'KVKK Aydınlatma Metni' },
        { path: '/veri-isleyici-sozlesmesi', label: 'Veri İşleyici Sözleşmesi' },
      ],
    },
    cta: {
      title: 'Bize ulaşın',
      bodyStart: 'Ürün, iş birliği ve basın talepleriniz için',
      bodyEnd: 'adresine yazabilirsiniz.',
      primary: 'Ücretsiz deneyin',
      secondary: 'İletişim sayfası',
    },
    disambiguation:
      "Bu sayfa Buaze adlı yazılım şirketini anlatır; Çiçewa dilinde 'buaze' olarak bilinen Securidaca longipedunculata bitkisiyle ilgili değildir.",
  },
  en: {
    crumb: 'About us',
    h1: 'About Buaze',
    lead: 'Buaze is software that helps businesses collect customer feedback with QR codes and send customers on to their review pages on platforms such as Google. It is built for restaurants, hotels, clinics, shops and service businesses.',
    lead2: 'We started in Istanbul in 2026. The product works in Turkish and English: the panel, the customer form and the e-mails are available in both languages.',
    factsTitle: 'Buaze at a glance',
    facts: {
      founded: 'Founded',
      based: 'Based in',
      legalName: 'Legal name',
      mersis: 'MERSIS no',
      tax: 'Tax office / no',
      product: 'Product',
      productValue: 'QR feedback and review links (SaaS)',
      languages: 'Languages',
      languagesValue: 'Turkish, English',
      contact: 'Contact',
      careers: 'Careers',
      careersValue: 'No open positions right now. You can send a general application with your CV to the support address.',
    },
    flow: {
      title: 'The customer rates, and the flow follows your threshold',
      lead: 'Every customer sees the public review link; below your threshold they can write to you first.',
      steps: [
        { title: 'Scans the QR code and rates', body: 'They pick 1 to 5 stars. No app to install and no account to open.' },
        { title: 'At or above the threshold: the review page opens', body: "The customer goes on to your chosen platform's review page, for example Google." },
        { title: 'Below it: they can write to you first', body: 'A private feedback form opens; the public review link is shown on the same screen.' },
      ],
      note: 'You choose the threshold in the panel: 4 or 5 stars. The default is 5 stars.',
    },
    product: {
      title: "What's in the panel",
      lead: 'Every step, from collecting feedback to replying, in one account.',
      cards: [
        {
          title: 'Review links',
          body: 'Manage the review links of 10 platforms in one panel: Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare. Links are checked automatically every day.',
          link: { path: '/integrations', label: 'Platform links' },
        },
        {
          title: 'Feedback and replies',
          body: 'Feedback from your QR codes arrives in one inbox, and every new piece of 1–3 star feedback triggers an e-mail alert. Pulse AI drafts a reply; you edit and approve it.',
          link: { path: '/features/review-management', label: 'Review management' },
        },
        {
          title: 'Menu, surveys and audits',
          body: 'The same account includes a QR menu with a ready-made design, short surveys you can start from 8 ready templates, and the Audit Center for hygiene or shift checklists.',
          link: { path: '/features', label: 'All features' },
        },
        {
          title: 'Teams and multiple businesses',
          body: 'Invite teammates with a manager, staff or viewer role. Manage several businesses from one account and switch between them quickly.',
          link: null,
        },
      ],
    },
    principles: {
      title: 'How we treat reviews and customer data',
      lead: 'This is not a promise; it is how the product works today.',
      items: [
        {
          title: "We don't touch reviews",
          body: 'Buaze does not delete, hide or edit reviews. It does not write fake reviews or have them written.',
        },
        {
          title: 'No rewards for reviews',
          body: 'Buaze offers no discount, gift or reward in exchange for a review. Replies sent from the panel are blocked if they offer a reward for a review or ask the customer to change one.',
        },
        {
          title: 'You have the final say',
          body: 'Pulse AI drafts replies to feedback, and a draft goes nowhere until you send it. Automatic replies to Google reviews only run if you turn them on.',
        },
        {
          title: 'We are open about data',
          body: "The customer form asks for consent under KVKK, Turkey's data protection law. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box. IP addresses are anonymised after 90 days. The database runs in the EU (Frankfurt); some sub-processors are in the US and are listed in the Data Processing Agreement. For Pulse AI drafts, the feedback text is sent to an AI provider (Anthropic, with OpenAI as a backup).",
        },
      ],
      links: [
        { path: '/google-compliance', label: "Google's review rules and Buaze" },
        { path: '/privacy', label: 'Privacy policy' },
        { path: '/veri-isleyici-sozlesmesi', label: 'Data Processing Agreement' },
      ],
    },
    cta: {
      title: 'Get in touch',
      bodyStart: 'For product, partnership or press requests, write to',
      bodyEnd: '.',
      primary: 'Start free trial',
      secondary: 'Contact page',
    },
    disambiguation:
      "This page is about Buaze, the software company — not Securidaca longipedunculata, the plant known as 'buaze' in Chichewa.",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/about', ...META[lang] });
}

const SECTION = 'py-[56px] lg:py-[88px]';

export default async function AboutPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  const company = await getCompanyFacts();

  // The Organization node lives in the locale layout (@id ORGANIZATION_ID);
  // this page points at it instead of declaring a second one. The plant
  // disambiguation stays in structured data only, not in visible copy.
  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/about',
    type: 'AboutPage',
    name: copy.h1,
    description: META[lang].description,
    photo: 'hakkimizda',
    crumbs: [{ name: copy.crumb }],
    mainEntityId: ORGANIZATION_ID,
    extra: { disambiguatingDescription: copy.disambiguation },
  });

  const facts: Array<{ term: string; value: ReactNode }> = [
    { term: copy.facts.founded, value: '2026' },
    { term: copy.facts.based, value: company.addressDisplay[lang] },
    ...(company.legalName ? [{ term: copy.facts.legalName, value: company.legalName }] : []),
    ...(company.registry
      ? [
          { term: copy.facts.mersis, value: company.registry.mersisNo },
          { term: copy.facts.tax, value: `${company.registry.taxOffice}, ${company.registry.taxNo}` },
        ]
      : []),
    { term: copy.facts.product, value: copy.facts.productValue },
    { term: copy.facts.languages, value: copy.facts.languagesValue },
    {
      term: copy.facts.contact,
      value: (
        <a href={`mailto:${company.supportEmail}`} className="rt-link">
          {company.supportEmail}
        </a>
      ),
    },
    // §57 — /careers was retired (no open positions); its note lives here.
    { term: copy.facts.careers, value: copy.facts.careersValue },
  ];

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PhotoHero locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} photo="hakkimizda" titleId="about-title">
          <p className="rt-t-muted">{copy.lead2}</p>
        </PhotoHero>

        {/* Company facts — same source as the footer and the Organization node */}
        <section aria-labelledby="about-facts-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container rt-answer">
            <h2 id="about-facts-title" className="rt-t-h1">
              {copy.factsTitle}
            </h2>
            <dl className="rt-rows">
              {facts.map((fact) => (
                <div key={fact.term}>
                  <dt>{fact.term}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* How the review flow works (spec D1) */}
        <section aria-labelledby="about-flow-title" className={SECTION}>
          <div className="rt-container">
            <div className="rt-panel">
              <div className="rt-section-head__text">
                <h2 id="about-flow-title" className="rt-t-h1">
                  {copy.flow.title}
                </h2>
                <p className="rt-t-lead">{copy.flow.lead}</p>
              </div>
              <div className="mt-12 lg:mt-16">
                <PulseSteps items={copy.flow.steps} />
              </div>
              <p className="rt-t-muted mt-10">{copy.flow.note}</p>
            </div>
          </div>
        </section>

        {/* What's in the panel */}
        <section aria-labelledby="about-product-title" className={SECTION}>
          <div className="rt-container">
            <div className="rt-section-head__text">
              <h2 id="about-product-title" className="rt-t-h1">
                {copy.product.title}
              </h2>
              <p className="rt-t-lead">{copy.product.lead}</p>
            </div>
            <ul className="rt-ruled rt-ruled--2 mt-12 lg:mt-16">
              {copy.product.cards.map((card) => (
                <li key={card.title}>
                  <h3>{card.title}</h3>
                  <p>{card.body}</p>
                  {card.link ? (
                    <Link href={`/${lang}${card.link.path}`} className="rt-link-arrow mt-4">
                      {card.link.label}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Principles — behaviour, not certification (spec D2) */}
        <section aria-labelledby="about-principles-title" className={SECTION}>
          <div className="rt-container rt-answer">
            <div className="rt-faq__aside">
              <h2 id="about-principles-title" className="rt-t-h2">
                {copy.principles.title}
              </h2>
              <p className="rt-t-muted">{copy.principles.lead}</p>
              <ul className="grid gap-3">
                {copy.principles.links.map((link) => (
                  <li key={link.path}>
                    <Link href={`/${lang}${link.path}`} className="rt-link-arrow">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <ul className="rt-rows rt-rows--stack">
              {copy.principles.items.map((item) => (
                <li key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="h-10 lg:h-16" />
        <ClosingPanel id="about-cta-title" locale={lang} title={copy.cta.title}>
          <p className="rt-t-lead" style={{ color: 'rgba(255,255,255,.88)' }}>
            {copy.cta.bodyStart}{' '}
            <a href={`mailto:${company.supportEmail}`} className="rt-hero__more">
              {company.supportEmail}
            </a>
            {lang === 'tr' ? ' ' : ''}
            {copy.cta.bodyEnd} {SUPPORT_HOURS[lang]}
          </p>
          <div className="rt-btn-group">
            <Link href={`/${lang}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
              {copy.cta.primary}
            </Link>
            <Link href={`/${lang}/contact`} className="rt-btn rt-btn--ghost-white">
              {copy.cta.secondary}
            </Link>
          </div>
        </ClosingPanel>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
