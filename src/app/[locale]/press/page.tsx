import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import BuazeLogo from '@/components/marketing/BuazeLogo';
import CopyTextButton from '@/components/marketing/company/CopyTextButton';
import { PageHead, SitePhoto } from '@/components/marketing/ritim/blocks';
import { siteImage, type SiteImageName } from '@/components/marketing/ritim/media';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { SITE_URL, SITE_HOST } from '@/lib/site';
import { getCompanyFacts, ORGANIZATION_ID, SUPPORT_HOURS } from '@/lib/company-facts';
import { getSiteSettings } from '@/lib/site-settings';
import type { Locale } from '@/lib/translations';

/**
 * /press — company descriptions in three lengths, verified company facts
 * (getCompanyFacts: same source as the footer and the Organization JSON-LD),
 * the logo and brand colours, product pictures to download (our own renders,
 * docs/design/MARKETING_IMAGES.md), and one press contact (support@buaze.com).
 * The descriptions describe the review flow exactly as it works (spec D1)
 * and Buaze's behaviour without any certification (D2).
 * ISR (1 day); nothing here reads headers()/cookies()/searchParams.
 */

export const revalidate = 86400;

type Lang = 'tr' | 'en';

const META = {
  tr: {
    title: 'Basın kiti: şirket bilgileri, logo ve görseller',
    description:
      'Buaze basın kiti: üç uzunlukta şirket tanımı, temel şirket bilgileri, SVG logo ve marka renkleri. Basın talepleriniz için support@buaze.com adresine yazın.',
  },
  en: {
    title: 'Press kit: company facts, logo and pictures',
    description:
      'The Buaze press kit: company descriptions in three lengths, key company facts, the SVG logo and brand colours. For press requests, write to support@buaze.com.',
  },
} as const;

const PLATFORMS_TR =
  'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare';
const PLATFORMS_EN =
  'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare';

const MEDIUM_TR = `Buaze, restoran, otel, klinik ve mağaza gibi işletmeler için geliştirilen bir geri bildirim ve yorum bağlantısı yazılımıdır. Müşteri QR kodu okutup puan verir; işletmenin belirlediği eşik ve üzerindeki puanlarda seçilen platformun yorum sayfası açılır, eşiğin altındaki puanlarda müşteri önce işletmeye özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda görünür. Buaze 10 platformun yorum bağlantısını yönetir: ${PLATFORMS_TR}.`;
const MEDIUM_EN = `Buaze is feedback and review-link software for businesses such as restaurants, hotels, clinics and shops. The customer scans a QR code and gives a rating; at or above the threshold the business sets, the chosen platform's review page opens, and below it the customer can first send the business private feedback, with the public review link shown on the same screen. Buaze manages review links for 10 platforms: ${PLATFORMS_EN}.`;

const COPY = {
  tr: {
    crumb: 'Basın kiti',
    h1: 'Buaze basın kiti',
    lead: 'Buaze hakkında yazarken kullanabileceğiniz şirket tanımlarını, temel şirket bilgilerini, logoyu, marka renklerini ve ürün görsellerini burada bulabilirsiniz.',
    factsTitle: 'Şirket bilgileri',
    facts: {
      brand: 'Marka',
      legalName: 'Ticari unvan',
      mersis: 'MERSİS no',
      tax: 'Vergi dairesi / no',
      founded: 'Kuruluş',
      based: 'Merkez',
      product: 'Ürün',
      productValue: 'QR ile müşteri geri bildirimi ve yorum bağlantıları yazılımı (SaaS)',
      languages: 'Diller',
      languagesValue: 'Türkçe, İngilizce',
      website: 'Web sitesi',
      press: 'Basın iletişimi',
    },
    descTitle: 'Şirket tanımı',
    descLead: 'Üç farklı uzunlukta; olduğu gibi kullanabilirsiniz.',
    descriptions: [
      {
        id: 'short',
        label: 'Kısa (1 cümle)',
        aria: 'Kısa tanımı kopyala',
        text: 'Buaze, işletmelerin müşteri geri bildirimini QR kodla topladığı ve müşterilerini Google gibi platformlardaki yorum sayfalarına yönlendirdiği bir yazılım hizmetidir.',
      },
      { id: 'medium', label: 'Orta (3 cümle)', aria: 'Orta uzunluktaki tanımı kopyala', text: MEDIUM_TR },
      {
        id: 'long',
        label: 'Uzun (paragraf)',
        aria: 'Uzun tanımı kopyala',
        text: `${MEDIUM_TR} Geri bildirimler tek gelen kutusunda toplanır; Pulse AI yanıt taslağı hazırlar, yanıtı işletme onaylar. Panelde analitik, QR menü, kısa anketler, denetim kontrol listeleri ve ekip rolleri de bulunur. Buaze yorum silmez, gizlemez veya değiştirmez ve yorum karşılığında ödül sunmaz. Şirket 2026'da İstanbul'da kuruldu; ürün Türkçe ve İngilizce kullanılabilir.`,
      },
    ],
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    brandTitle: 'Logo ve renkler',
    brandLead: 'Logoyu orantısını değiştirmeden ve çevresinde yeterli boşluk bırakarak kullanın; renkleri aşağıdaki değerlerle eşleştirin.',
    logo: 'Logo',
    logoDownload: 'Logoyu indir (SVG)',
    icon: 'Uygulama simgesi',
    iconDownload: 'Simgeyi indir (SVG)',
    iconAlt: 'Buaze uygulama simgesi',
    palette: 'Renk paleti',
    colors: [
      { name: 'Grafit', hex: '#0A0A0A', use: 'Metin ve koyu yüzeyler' },
      { name: 'Lime', hex: '#C6F24E', use: 'Vurgu rengi ve ana düğmeler' },
      { name: 'Koyu lime', hex: '#A8D62E', use: 'Üzerine gelme durumu' },
      { name: 'Açık lime', hex: '#EAF9B8', use: 'Yumuşak arka planlar' },
    ],
    photosTitle: 'Ürün görselleri',
    photosLead: 'Buaze ile ilgili haberlerde kaynak göstererek kullanabilirsiniz. Görsellerdeki işletme ve veriler örnektir.',
    photoDownload: 'JPG olarak indirin',
    profilesTitle: 'Bağımsız profiller',
    profilesLead: "Buaze'nin bağımsız kaynaklardaki kayıtları.",
    profileDesc: {
      Wikidata: "Buaze'nin Wikidata kaydı.",
      G2: "G2'deki Buaze profili.",
      Crunchbase: "Crunchbase'deki şirket profili.",
      Capterra: "Capterra'daki Buaze profili.",
    } as Record<string, string>,
    contactTitle: 'Bir haber ya da yazı mı hazırlıyorsunuz?',
    contactBody: 'Görüşme ve bilgi talepleriniz için support@buaze.com adresine yazın; konu satırına “Basın” eklemeniz yeterli.',
    mailSubject: 'Basın',
  },
  en: {
    crumb: 'Press kit',
    h1: 'Buaze press kit',
    lead: 'Company descriptions, key facts, the logo, the brand colours and product pictures you can use when writing about Buaze.',
    factsTitle: 'Company facts',
    facts: {
      brand: 'Brand',
      legalName: 'Legal name',
      mersis: 'MERSIS no',
      tax: 'Tax office / no',
      founded: 'Founded',
      based: 'Based in',
      product: 'Product',
      productValue: 'Software for QR customer feedback and review links (SaaS)',
      languages: 'Languages',
      languagesValue: 'Turkish, English',
      website: 'Website',
      press: 'Press contact',
    },
    descTitle: 'Company description',
    descLead: 'Three lengths; use them as they are.',
    descriptions: [
      {
        id: 'short',
        label: 'Short (1 sentence)',
        aria: 'Copy the short description',
        text: 'Buaze is software that helps businesses collect customer feedback with QR codes and send customers on to their review pages on platforms such as Google.',
      },
      { id: 'medium', label: 'Medium (3 sentences)', aria: 'Copy the medium description', text: MEDIUM_EN },
      {
        id: 'long',
        label: 'Long (paragraph)',
        aria: 'Copy the long description',
        text: `${MEDIUM_EN} Feedback arrives in one inbox; Pulse AI drafts replies, and the business approves every reply. The panel also includes analytics, a QR menu, short surveys, audit checklists and team roles. Buaze does not delete, hide or edit reviews, and it offers no rewards for reviews. The company was founded in Istanbul in 2026; the product is available in Turkish and English.`,
      },
    ],
    copy: 'Copy',
    copied: 'Copied',
    brandTitle: 'Logo and colours',
    brandLead: 'Use the logo without changing its proportions and with clear space around it; match colours to the values below.',
    logo: 'Logo',
    logoDownload: 'Download logo (SVG)',
    icon: 'App icon',
    iconDownload: 'Download icon (SVG)',
    iconAlt: 'Buaze app icon',
    palette: 'Colour palette',
    colors: [
      { name: 'Graphite', hex: '#0A0A0A', use: 'Text and dark surfaces' },
      { name: 'Lime', hex: '#C6F24E', use: 'Accent and primary buttons' },
      { name: 'Lime deep', hex: '#A8D62E', use: 'Hover state' },
      { name: 'Lime soft', hex: '#EAF9B8', use: 'Soft backgrounds' },
    ],
    photosTitle: 'Product pictures',
    photosLead: 'Free to use in stories about Buaze, with credit. The business and data shown are samples.',
    photoDownload: 'Download JPG',
    profilesTitle: 'Independent profiles',
    profilesLead: "Buaze's entries on independent sites.",
    profileDesc: {
      Wikidata: "Buaze's Wikidata entry.",
      G2: 'Buaze on G2.',
      Crunchbase: 'Company profile on Crunchbase.',
      Capterra: 'Buaze on Capterra.',
    } as Record<string, string>,
    contactTitle: 'Working on a story?',
    contactBody: 'For interviews and information requests, write to support@buaze.com and add “Press” to the subject line.',
    mailSubject: 'Press',
  },
} as const;

const PRESS_PHOTOS: readonly SiteImageName[] = ['masa-karti-kafe', 'qr-seti', 'yorum-telefon', 'hakkimizda'];

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/press', ...META[lang] });
}

const SECTION = 'py-[56px] lg:py-[88px]';

export default async function PressPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  // Sequential on purpose: the pooled DB connection is single-lane (§14.1).
  const company = await getCompanyFacts();
  const settings = await getSiteSettings();

  // External profiles that ops configured in Site Settings (only real URLs).
  const profiles = [
    { label: 'Wikidata', url: settings.wikidataUrl },
    { label: 'G2', url: settings.g2Url },
    { label: 'Crunchbase', url: settings.crunchbaseUrl },
    { label: 'Capterra', url: settings.capterraUrl },
  ].filter((p): p is { label: string; url: string } => typeof p.url === 'string' && p.url.length > 0);

  const mailHref = `mailto:${company.supportEmail}?subject=${encodeURIComponent(copy.mailSubject)}`;

  const facts: Array<{ term: string; value: ReactNode }> = [
    { term: copy.facts.brand, value: 'Buaze' },
    ...(company.legalName ? [{ term: copy.facts.legalName, value: company.legalName }] : []),
    ...(company.registry
      ? [
          { term: copy.facts.mersis, value: company.registry.mersisNo },
          { term: copy.facts.tax, value: `${company.registry.taxOffice}, ${company.registry.taxNo}` },
        ]
      : []),
    { term: copy.facts.founded, value: '2026' },
    { term: copy.facts.based, value: company.addressDisplay[lang] },
    { term: copy.facts.product, value: copy.facts.productValue },
    { term: copy.facts.languages, value: copy.facts.languagesValue },
    {
      term: copy.facts.website,
      value: (
        <a href={`${SITE_URL}/${lang}`} className="rt-link">
          {SITE_HOST}
        </a>
      ),
    },
    {
      term: copy.facts.press,
      value: (
        <a href={mailHref} className="rt-link">
          {company.supportEmail}
        </a>
      ),
    },
  ];

  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/press',
    name: copy.h1,
    description: META[lang].description,
    photo: 'masa-karti-kafe',
    crumbs: [{ name: copy.crumb }],
    extra: { about: { '@id': ORGANIZATION_ID } },
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} titleId="press-title" />

        {/* Company facts */}
        <section aria-labelledby="press-facts-title" className="pb-[56px] lg:pb-[88px]">
          <div className="rt-container rt-answer">
            <h2 id="press-facts-title" className="rt-t-h2">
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

        {/* Company descriptions */}
        <section aria-labelledby="press-desc-title" className={SECTION}>
          <div className="rt-container rt-answer">
            <div className="rt-faq__aside">
              <h2 id="press-desc-title" className="rt-t-h2">
                {copy.descTitle}
              </h2>
              <p className="rt-t-muted">{copy.descLead}</p>
            </div>
            <div className="grid gap-10">
              {copy.descriptions.map((d) => (
                <article key={d.id} aria-labelledby={`press-desc-${d.id}`} className="grid justify-items-start gap-4 border-t border-[var(--rt-line)] pt-6 first:border-[var(--rt-ink-900)]">
                  <h3 id={`press-desc-${d.id}`} className="rt-t-h5">
                    {d.label}
                  </h3>
                  <p className="rt-t-body-lg rt-t-muted">{d.text}</p>
                  <CopyTextButton text={d.text} label={copy.copy} copiedLabel={copy.copied} ariaLabel={d.aria} />
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Logo and colours */}
        <section aria-labelledby="press-brand-title" className={SECTION}>
          <div className="rt-container">
            <div className="rt-section-head__text">
              <h2 id="press-brand-title" className="rt-t-h2">
                {copy.brandTitle}
              </h2>
              <p className="rt-t-lead">{copy.brandLead}</p>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {[
                { title: copy.logo, href: '/buaze-logo.svg', file: 'buaze-logo.svg', label: copy.logoDownload, art: <BuazeLogo size={112} /> },
                {
                  title: copy.icon,
                  href: '/favicon.svg',
                  file: 'buaze-icon.svg',
                  label: copy.iconDownload,
                  art: <img src="/favicon.svg" alt={copy.iconAlt} width={112} height={112} loading="lazy" decoding="async" />,
                },
              ].map((item) => (
                <div key={item.href}>
                  <div className="rt-panel grid place-items-center" style={{ aspectRatio: '16 / 9' }}>
                    {item.art}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="rt-t-h5">{item.title}</h3>
                    <a href={item.href} download={item.file} className="rt-link-arrow">
                      {item.label}
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <h3 className="rt-t-h3 mt-14">{copy.palette}</h3>
            <ul className="mt-6 grid grid-cols-2 gap-6 lg:grid-cols-4">
              {copy.colors.map((c) => (
                <li key={c.hex}>
                  <div className="h-28 rounded-[var(--rt-r-md)] shadow-[inset_0_0_0_1px_rgba(10,10,10,.08)]" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                  <p className="mt-3 font-semibold">
                    {c.name} <span className="font-normal text-[var(--rt-ink-500)]">{c.hex}</span>
                  </p>
                  <p className="rt-t-sm rt-t-muted">{c.use}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Product pictures: our own renders */}
        <section aria-labelledby="press-photos-title" className={SECTION}>
          <div className="rt-container">
            <div className="rt-section-head__text">
              <h2 id="press-photos-title" className="rt-t-h2">
                {copy.photosTitle}
              </h2>
              <p className="rt-t-lead">{copy.photosLead}</p>
            </div>
            <ul className="mt-10 grid gap-x-6 gap-y-10 md:grid-cols-2">
              {PRESS_PHOTOS.map((name) => {
                const image = siteImage(name, lang);
                return (
                  <li key={name}>
                    <figure>
                      <div className="rt-photo" style={{ aspectRatio: '4 / 3' }}>
                        <SitePhoto name={name} locale={lang} sizes="(max-width: 767px) 92vw, 616px" />
                      </div>
                      <figcaption className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
                        <span className="rt-t-sm rt-t-muted max-w-[44ch]">{image.alt}</span>
                        <a href={image.src} download={`buaze-${name}.jpg`} className="rt-link-arrow">
                          {copy.photoDownload}
                        </a>
                      </figcaption>
                    </figure>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Independent profiles — only when ops configured real URLs */}
        {profiles.length > 0 ? (
          <section aria-labelledby="press-profiles-title" className={SECTION}>
            <div className="rt-container rt-answer">
              <div className="rt-faq__aside">
                <h2 id="press-profiles-title" className="rt-t-h2">
                  {copy.profilesTitle}
                </h2>
                <p className="rt-t-muted">{copy.profilesLead}</p>
              </div>
              <ul className="rt-rows">
                {profiles.map((p) => (
                  <li key={p.label}>
                    <h3>
                      <a href={p.url} target="_blank" rel="noopener noreferrer" className="rt-link">
                        {p.label}
                      </a>
                    </h3>
                    <p>{copy.profileDesc[p.label]}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        ) : null}

        {/* Press contact */}
        <section aria-labelledby="press-contact-title" className="pb-[72px] pt-[40px] lg:pb-[112px] lg:pt-[56px]">
          <div className="rt-container">
            <div className="rt-cta-panel">
              <div className="rt-cta-panel__left">
                <h2 id="press-contact-title" className="rt-t-h1">
                  {copy.contactTitle}
                </h2>
              </div>
              <div className="rt-cta-panel__right">
                <p style={{ color: 'rgba(255,255,255,.82)' }}>
                  {copy.contactBody} {SUPPORT_HOURS[lang]}
                </p>
                <a href={mailHref} className="rt-btn rt-btn--primary">
                  {company.supportEmail}
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
