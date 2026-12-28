import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { FEATURE_SECTION_Y, FeatureCtaSection, FeatureFaqSection } from '@/components/marketing/FeaturePageLayout';
import { AnswerBlock, PageHead, SitePhoto } from '@/components/marketing/ritim/blocks';
import type { SiteImageName } from '@/components/marketing/ritim/media';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata, howToNode, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';

// ISR: inherits `revalidate = 3600` from `[locale]/layout.tsx`.

const META = {
  tr: {
    title: 'Nasıl çalışır: QR kodla yorum toplama adım adım',
    description:
      'QR ile yorum toplama dört adımda: işletmenizi ekleyin, QR kodunuzu yerleştirin, müşteriniz puan versin, geri bildirimi yanıtlayın. 14 gün ücretsiz deneyin.',
  },
  en: {
    title: 'How it works: collecting reviews with QR',
    description:
      'Collecting reviews with QR codes in four steps: add your business, place your QR code, let customers rate, reply to feedback. 14 days free, no card needed.',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/how-it-works', ...META[lang] });
}

const COPY = {
  tr: {
    title: 'QR ile yorum toplama nasıl çalışır',
    lead:
      'Panelden QR kodunuzu oluşturursunuz, müşteriniz puan verir, size gelen geri bildirimi tek yerden yanıtlarsınız. Teknik bilgi gerekmez.',
    heroPrimary: 'Ücretsiz deneyin',
    heroSecondary: 'Paketleri görün',
    steps: [
      {
        title: 'İşletmenizi ve platformlarınızı ekleyin',
        body:
          'Kurulum tek ekrandır: işletmenizi Google’da adıyla bulup seçersiniz, ilk QR kodunuz hazır olur. Google kaydınızı seçtiğinizde resmi yorum bağlantınız da oluşturulur; kaydınız yoksa bilgileri elle yazarsınız.',
        details: [
          'Google profilinizi seçmek için Google hesabıyla giriş gerekmez',
          'İlk QR kodunuz PDF ve PNG olarak e-postanıza da gelir',
          '10 yorum platformunun bağlantısını panelden eklersiniz; bağlantılar her gün otomatik kontrol edilir',
        ],
      },
      {
        title: 'QR kodunuzu oluşturun ve yerleştirin',
        body:
          'İstediğiniz kadar QR kod oluşturun; isterseniz masa veya oda etiketi ekleyin ve kodu bir platforma bağlayın. Kodu masa üçgeni, masa kartı, çıkartma ya da adisyon kartı olarak yazdırın veya PNG olarak indirin; masaya, adisyona, kapıya veya pakete koyun.',
        details: [
          '6 hazır renk ya da kendi renginiz',
          'Okunması zor renklerde sihirbaz uyarır',
          'Bağlantı değişirse kodu yeniden basmazsınız',
        ],
      },
      {
        title: 'Müşteri puan verir',
        body:
          'Müşteri QR kodu okutur ve puan verir. Puan ne olursa olsun sonraki ekran aynıdır: seçtiğiniz platformun yorum düğmesi ve size özel not alanı. Müşteri birini ya da ikisini kullanır.',
        details: [
          'Puan, yıldıza dokunulduğu anda kaydedilir',
          'Form, müşterinin tarayıcı diline göre Türkçe ya da İngilizce açılır',
          'KVKK aydınlatma ve açık rıza onayı; geri bildirim formunda kampanya izni sorulmaz',
        ],
      },
      {
        title: 'Yanıtlayın ve takip edin',
        body:
          '1–3 yıldızlık her geri bildirimde size anında e-posta, bildirimi açtıysanız telefon bildirimi gelir. Müşteri e-posta adresini bıraktıysa yanıtınızı e-postayla gönderirsiniz; isterseniz Pulse AI 2–4 cümlelik bir taslak hazırlar. Taslak siz göndermeden gitmez. Geri bildirim gelen haftalarda her pazartesi haftalık özet e-postası gelir.',
        details: [
          'Pulse AI: sıcak, resmi ya da özür dileyen ton',
          '7, 30, 90 gün ve 12 aylık raporlar',
          'Geri bildirimleri CSV olarak indirebilirsiniz',
        ],
      },
    ],
    sameScreenTitle: 'Neden her puanda aynı ekran açılır?',
    sameScreenBody: [
      'Google, yalnızca memnun müşterilerden yorum istemeyi yasaklar. Bu yüzden Buaze’de bir yıldız da beş yıldız da aynı ekrana gider: önce yorum düğmesi, altında size özel not alanı. Yorum sayfası kendiliğinden açılmaz, nerede yazacağına müşteri karar verir.',
      'Buaze yorum silmez, gizlemez veya değiştirmez; sahte yorum yazmaz ve yorum karşılığında indirim, hediye ya da ödül sunmaz.',
    ],
    sameScreenLink: 'Google yorum kuralları ve Buaze akışı',
    faqTitle: 'Kurulum ve kullanım hakkında',
    faqs: [
      {
        q: 'Müşterinin bir uygulama indirmesi gerekiyor mu?',
        a: 'Hayır. QR kod, telefonun tarayıcısında açılan bir sayfaya gider; müşteri uygulama indirmez ya da hesap açmaz.',
      },
      {
        q: 'QR kodu nereye koymalıyım?',
        a: 'Müşterinin hizmeti aldıktan sonra rahatça göreceği yerlere: masa, adisyon, kasa, kapı ya da paket. Masa veya oda etiketi eklerseniz düşük puan e-postasında ve CSV dışa aktarımında hangi koddan geldiğini görürsünüz.',
      },
      {
        q: 'Birden çok şubem var, ne yapmalıyım?',
        a: 'Her şubeyi ayrı bir işletme olarak eklersiniz. Panelde işletmeler arasında tek tıkla geçer, işletmeler tablosunda son 30 günün yorum sayısını, puanını ve bağlantı durumunu yan yana görürsünüz.',
      },
      {
        q: 'Yorum düğmesinin açtığı platformu sonradan değiştirebilir miyim?',
        a: 'Evet. Varsayılan platformu panelden istediğiniz zaman değiştirebilirsiniz; QR kodlarınızı yeniden basmanız gerekmez.',
      },
    ],
    ctaTitle: 'Buaze’yi 14 gün ücretsiz deneyin',
    crumb: 'Nasıl çalışır',
    howToDescription:
      'Buaze ile QR kodla puan ve geri bildirim toplamanın dört adımı: kurulum, QR kodun yerleştirilmesi, müşterinin puanı ve geri bildirime yanıt.',
  },
  en: {
    title: 'How collecting reviews with QR works',
    lead:
      'You create your QR code in the panel, your customer gives a rating, and you answer the feedback from one place. No technical skills needed.',
    heroPrimary: 'Start free trial',
    heroSecondary: 'See plans',
    steps: [
      {
        title: 'Add your business and platforms',
        body:
          'Setup is a single screen: find your business on Google by name, pick it, and your first QR code is ready. Picking your Google listing also creates your official review link; if you have no listing, type the details yourself.',
        details: [
          'No Google sign-in needed to pick your profile',
          'Your first QR code also arrives by e-mail as PDF and PNG',
          'Add links for 10 review platforms in the panel; they are checked automatically every day',
        ],
      },
      {
        title: 'Create and place your QR code',
        body:
          'Create as many QR codes as you need, add a table or room label if you like and tie a code to one platform. Print it as a table tent, table card, sticker or bill card, or download it as PNG, then put it on tables, bills, doors or packages.',
        details: [
          '6 preset colors or your own',
          'The wizard warns about colors that are hard to scan',
          'If a link changes, you do not reprint the code',
        ],
      },
      {
        title: 'The customer gives a rating',
        body:
          'The customer scans the QR code and gives a rating. Whatever the rating, the next screen is the same: a review button for your chosen platform and a private note to you. The customer can use either, or both.',
        details: [
          'The rating is saved the moment a star is tapped',
          'The form opens in Turkish or English, following the browser language',
          'KVKK notice and explicit consent. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box',
        ],
      },
      {
        title: 'Reply and keep track',
        body:
          'Every 1–3 star piece of feedback triggers an instant e-mail and, if turned on, a phone notification. If the customer left an e-mail address, you reply by e-mail; on request Pulse AI prepares a 2–4 sentence draft, which goes nowhere until you send it. In weeks with feedback, a weekly summary e-mail arrives every Monday.',
        details: [
          'Pulse AI: warm, formal or apologetic tone',
          'Reports for 7, 30 and 90 days and 12 months',
          'Download feedback as CSV',
        ],
      },
    ],
    sameScreenTitle: 'Why is the screen the same at every rating?',
    sameScreenBody: [
      'Google forbids asking only happy customers for reviews. So in Buaze one star and five stars lead to the same screen: the review button first, a private note to you below it. The review page never opens on its own; the customer decides where to write.',
      'Buaze does not delete, hide or change reviews; it does not write fake reviews and offers no discount, gift or reward for a review.',
    ],
    sameScreenLink: 'Google review rules and the Buaze flow',
    faqTitle: 'About setup and daily use',
    faqs: [
      {
        q: 'Does the customer need to download an app?',
        a: 'No. The QR code opens a page in the phone’s browser; the customer does not download an app or create an account.',
      },
      {
        q: 'Where should I put the QR code?',
        a: 'Where customers can see it easily after the service: tables, bills, the till, the door or the package. If you add a table or room label, the low-rating e-mail and the CSV export show which code the feedback came from.',
      },
      {
        q: 'I have several locations. What should I do?',
        a: 'Add each location as a separate business. You switch between businesses in one click, and the businesses table shows each one’s last 30 days of reviews, rating and link status side by side.',
      },
      {
        q: 'Can I change the platform the review button opens later?',
        a: 'Yes. You can change the default platform in the panel at any time; you do not need to reprint your QR codes.',
      },
    ],
    ctaTitle: 'Try Buaze free for 14 days',
    crumb: 'How it works',
    howToDescription:
      'The four steps to collecting ratings and feedback with QR codes in Buaze: setup, placing the QR code, the customer’s rating and replying to feedback.',
  },
} as const;

/** One picture per step, in step order. */
const STEP_PHOTOS: readonly SiteImageName[] = ['google-profil', 'qr-seti', 'masa-karti-kafe-dikey', 'pulse-ai-taslak'];

export default async function HowItWorksPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const locale = (await params).locale === 'en' ? 'en' : 'tr';
  const base = `/${locale}`;
  const copy = COPY[locale];

  const jsonLd = buildPageGraph({
    locale,
    path: '/how-it-works',
    name: copy.title,
    description: META[locale].description,
    photo: 'qr-seti',
    crumbs: [{ name: copy.crumb }],
    faqs: copy.faqs,
    mainEntityId: `${pageUrl(locale, '/how-it-works')}#howto`,
    nodes: [howToNode(locale, '/how-it-works', { name: copy.title, description: copy.howToDescription, steps: copy.steps })],
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PageHead locale={locale} crumbs={[{ label: copy.crumb }]} title={copy.title} lead={copy.lead} titleId="hiw-title">
          <div className="rt-btn-group">
            <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
              {copy.heroPrimary}
            </Link>
            <Link href={`${base}/pricing`} className="rt-btn rt-btn--outline">
              {copy.heroSecondary}
            </Link>
          </div>
        </PageHead>

        {/* The steps feed the HowTo JSON-LD (id="step-N") */}
        <ol className="rt-container grid gap-[72px] pb-[56px] pt-6 lg:gap-[128px] lg:pb-[88px]">
          {copy.steps.map((step, i) => (
            <li key={step.title} id={`step-${i + 1}`} className={`rt-duo rt-duo--even${i % 2 === 1 ? ' rt-duo--swap' : ''}`}>
              <figure className="rt-photo" style={{ aspectRatio: '5 / 4' }}>
                <SitePhoto name={STEP_PHOTOS[i]} locale={locale} priority={i === 0} sizes="(max-width: 1023px) 92vw, 600px" />
              </figure>
              <div className="rt-duo__text">
                <h2 className="rt-t-h2">
                  {i + 1}. {step.title}
                </h2>
                <p className="rt-t-lead">{step.body}</p>
                <ul className="rt-lines !mt-2 w-full">
                  {step.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>

        <section aria-labelledby="hiw-same-screen-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <div className="rt-panel">
              <AnswerBlock id="hiw-same-screen-title" title={copy.sameScreenTitle} answer={copy.sameScreenBody[0]}>
                <p>{copy.sameScreenBody[1]}</p>
                <p>
                  <Link href={`${base}/google-compliance`} className="rt-link-arrow">
                    {copy.sameScreenLink}
                  </Link>
                </p>
              </AnswerBlock>
            </div>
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
