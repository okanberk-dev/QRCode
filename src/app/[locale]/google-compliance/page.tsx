import type { Metadata } from 'next';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { FEATURE_SECTION_Y, FeatureCtaSection, FeatureFaqSection, FeatureSectionHeading } from '@/components/marketing/FeaturePageLayout';
import { PhotoHero } from '@/components/marketing/ritim/blocks';
import { ProductScene } from '@/components/product-scenes/ProductScene';
import { DATA_COPY } from '@/lib/legal/subprocessors';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';

// ISR (1 day): trust/policy content changes rarely.
export const revalidate = 86400;

const POLICY_URL = {
  tr: 'https://support.google.com/contributionpolicy/answer/7400114?hl=tr',
  en: 'https://support.google.com/contributionpolicy/answer/7400114?hl=en',
} as const;

const META = {
  tr: {
    title: 'Google yorum kuralları ve QR yorum akışı',
    description:
      'Google’ın sahte yorum, teşvik ve seçici yorum isteme kuralları ile Buaze’nin müşteri akışı: hangi puanda hangi ekran açılır, adım adım.',
  },
  en: {
    title: 'Google review rules and our QR review flow',
    description:
      'Google’s rules on fake reviews, incentives and selective review requests, and what happens after each rating in the Buaze flow, step by step.',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/google-compliance', ...META[lang] });
}

const COPY = {
  tr: {
    title: 'Google yorum kuralları ve Buaze akışı',
    lead:
      'Google’ın işletme yorumlarıyla ilgili kurallarını, Buaze’de müşterinin hangi adımlardan geçtiğini ve işletme olarak nelere dikkat etmeniz gerektiğini tek sayfada anlatıyoruz.',
    heroPrimary: 'Akışı adım adım görün',
    heroSecondary: 'Sık sorulan sorular',
    rulesTitle: 'Google yorumlarında neler yasak',
    rulesLead:
      'Aşağıdaki özet, Google Haritalar kullanıcı katkısı politikasının işletmeleri en çok ilgilendiren maddeleridir. Hukuki görüş değildir; güncel metin için Google’ın politika sayfasına bakın.',
    rules: [
      {
        title: 'Sahte yorum',
        body: 'Gerçek bir deneyime dayanmayan yorumlar: işletme sahibinin, çalışanların ya da para karşılığı tutulan kişilerin yazdığı yorumlar.',
      },
      {
        title: 'Yorum karşılığı teşvik',
        body: 'Yorum yazdırmak, yorumu değiştirtmek ya da kaldırtmak için indirim, hediye, ikram veya ödeme sunmak.',
      },
      {
        title: 'Seçici yorum isteme',
        body: 'Yalnızca memnun müşterilerden yorum istemek ya da müşterileri olumsuz yorum yazmaktan caydırmak.',
      },
      {
        title: 'Çıkar çatışması',
        body: 'Kendi işletmenize kendiniz ya da yakınlarınız aracılığıyla yorum yazmak; rakip bir işletmeye olumsuz yorum yazmak ya da yazdırmak.',
      },
    ],
    rulesNote:
      'İşletmeler müşteri yorumlarını düzenleyemez veya silemez; kurallara aykırı bir yorumu yalnızca Google’a bildirebilir.',
    policyLink: 'Google Haritalar kullanıcı katkısı politikası',
    roleTitle: 'Buaze ne yapar, ne yapmaz',
    does: {
      title: 'Buaze bunları yapar',
      items: [
        'QR koduyla her müşteriye puan verme imkânı sunar.',
        'Belirlediğiniz eşik ve üzerindeki puanlarda seçtiğiniz platformun yorum sayfasını açar; eşiğin altında size özel geri bildirim formunu açar.',
        'Özel geri bildirimleri panelinizde toplar; 1–3 yıldızlık her geri bildirimde size e-posta gönderir.',
        'Pulse AI ile yanıt taslağı hazırlar; geri bildirim taslağı siz göndermeden gitmez, Google yorumlarına otomatik yanıt yalnız siz açarsanız çalışır.',
      ],
    },
    doesNot: {
      title: 'Buaze bunları yapmaz',
      items: [
        'Yorum silmez, gizlemez veya değiştirmez.',
        'Sahte yorum yazmaz ya da yazdırmaz.',
        'Yorum karşılığında indirim, hediye veya ödül sunmaz.',
        'Müşteri adına herkese açık platformlara yorum göndermez.',
        'Müşteriden yorumunu değiştirmesini ya da silmesini isteyen yanıtları göndermez; bu ifadeleri içeren yanıtlar engellenir.',
      ],
    },
    flowTitle: 'Akış adım adım',
    flowLead: 'Müşterinin QR kodu okuttuğu andan geri bildiriminin panelinize düştüğü ana kadar olanlar.',
    flow: [
      {
        title: 'QR kodu okutur',
        body: 'Müşteri masadaki, adisyondaki ya da kapıdaki QR kodu telefonuyla okutur; uygulama indirmez, hesap açmaz.',
      },
      {
        title: 'Puan verir',
        body: 'Açılan ilk ekran puan ekranıdır. Müşteri 1 ile 5 yıldız arasında puan verir.',
      },
      {
        title: 'Eşik ve üzerinde yorum sayfası açılır',
        body: 'Puan, belirlediğiniz eşik ve üzerindeyse (varsayılan 5 yıldız, isterseniz 4 yıldız) seçtiğiniz platformun yorum sayfası açılır. Müşteri yorumunu orada, kendi hesabıyla yazar.',
      },
      {
        title: 'Eşiğin altında size özel form açılır',
        body: 'Puan eşiğin altındaysa müşteri size özel geri bildirim yazar. Bu ekranda yorum sayfası bağlantısı yoktur; müşteri isterse platformda işletmenizi bulup yorumunu orada yazabilir.',
      },
      {
        title: 'Geri bildirim panelinize düşer',
        body: 'Özel geri bildirim panelinize düşer ve 1–3 yıldızlık her geri bildirimde size e-posta gelir. Müşteri e-posta adresini bıraktıysa yanıtınızı e-postayla gönderirsiniz.',
      },
    ],
    dutiesTitle: 'İşletme olarak dikkat etmeniz gerekenler',
    dutiesLead:
      'Buaze bir araçtır. Google’ın kurallarına uymak ve Google İşletme Profilinizi yönetmek işletmenin sorumluluğundadır.',
    duties: [
      'QR kodu tüm müşterilerinize gösterin; yalnızca memnun görünen müşterilere vermeyin.',
      'Yorum karşılığında indirim, ikram ya da hediye vermeyin. Anketlerde gösterebileceğiniz teşekkür kuponu yalnızca anketi tamamlayana verilir ve herkese açık bir yoruma bağlanmamalıdır.',
      'Çalışanlarınıza, ailenize ya da tanıdıklarınıza yorum yazdırmayın.',
      'Müşteriden yorumunu değiştirmesini ya da silmesini istemeyin.',
      'Kişisel verileri KVKK’ya uygun işleyin. Buaze formlarında aydınlatma metni ve açık rıza onayı bulunur. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında kampanya izni ayrı ve işaretsiz bir kutudur.',
    ],
    faqTitle: 'Google kuralları ve Buaze hakkında',
    faqs: [
      {
        q: 'Buaze yorumları siliyor veya gizliyor mu?',
        a: 'Hayır. Buaze herkese açık platformlardaki yorumları silemez, gizleyemez ya da değiştiremez. Müşteri yorumunu doğrudan Google’da ya da seçtiğiniz platformda, kendi hesabıyla yazar.',
      },
      {
        q: 'Eşiğin altında puan veren müşteri Google’a yorum yazabilir mi?',
        a: 'Evet. Buaze kimsenin yorum yazmasını engellemez; müşteri Google’da işletmenizi bulup yorum yazabilir. QR akışı ise eşiğin altındaki puandan sonra yorum sayfasını değil, size özel formu açar.',
      },
      {
        q: 'Eşik neyi değiştirir?',
        a: 'Eşik, yorum sayfasının hangi puanda açılacağını belirler; altında size özel form açılır. Panelde 4 ya da 5 yıldız seçebilirsiniz; varsayılan 5 yıldızdır. Google, yorumu yalnızca memnun müşterilerden istemeyi yasakladığı için eşiği seçerken yukarıdaki kuralları göz önünde bulundurun.',
      },
      {
        q: 'Buaze yorum karşılığında kupon veya indirim sunuyor mu?',
        a: 'Hayır. Buaze’de yoruma bağlı bir ödül özelliği yoktur. Anketlerde isteğe bağlı bir teşekkür kuponu gösterebilirsiniz; bu kupon yalnızca anketi tamamlayana gösterilir ve herkese açık bir yoruma bağlanmamalıdır.',
      },
      {
        q: 'Pulse AI müşteri yorumlarını değiştiriyor mu?',
        a: 'Hayır. Pulse AI yalnızca sizin yanıtınız için taslak hazırlar; müşterinin yazdığına dokunmaz. Taslağı siz düzenler ve gönderirsiniz; Google yorumlarına otomatik yanıt yalnız siz açarsanız çalışır. Taslak hazırlanırken ' + DATA_COPY.aiSent.tr + '.',
      },
      {
        q: 'Buaze, Google’ın iş ortağı mı?',
        a: 'Hayır. Buaze bağımsız bir yazılımdır; Google’ın iş ortağı değildir ve Google tarafından onaylanmamıştır. Google adı yalnızca hizmeti tanımlamak için kullanılır.',
      },
      {
        q: 'Formu dolduran müşterinin verileri nasıl işleniyor?',
        a: 'Formlarda KVKK aydınlatma metni ve açık rıza onayı bulunur. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında kampanya izni ayrı ve işaretsiz bir kutudur. IP adresleri 90 gün sonra anonimleştirilir. ' + DATA_COPY.hosting.tr,
      },
    ],
    ctaTitle: 'Akışı kendi işletmenizde deneyin',
    crumb: 'Google yorum kuralları',
  },
  en: {
    title: 'Google review rules and the Buaze flow',
    lead:
      'On one page: Google’s rules on business reviews, the steps a customer goes through in Buaze, and what you need to watch out for as a business.',
    heroPrimary: 'See the flow step by step',
    heroSecondary: 'Frequently asked questions',
    rulesTitle: 'What Google does not allow in reviews',
    rulesLead:
      'This summary covers the points of the Google Maps user-contributed content policy that matter most to businesses. It is not legal advice; see Google’s policy page for the current text.',
    rules: [
      {
        title: 'Fake reviews',
        body: 'Reviews that are not based on a real experience: reviews written by the owner, by staff or by people paid to write them.',
      },
      {
        title: 'Incentives for reviews',
        body: 'Offering discounts, gifts, free items or payment to get a review written, changed or removed.',
      },
      {
        title: 'Selective review requests',
        body: 'Asking only happy customers for reviews, or discouraging people from writing negative ones.',
      },
      {
        title: 'Conflicts of interest',
        body: 'Reviewing your own business yourself or through people close to you; writing, or arranging, negative reviews of a competitor.',
      },
    ],
    rulesNote: 'Businesses cannot edit or delete customer reviews; they can only report a review that breaks the rules to Google.',
    policyLink: 'Google Maps user-contributed content policy',
    roleTitle: 'What Buaze does, and what it does not',
    does: {
      title: 'What Buaze does',
      items: [
        'Gives every customer a way to leave a rating through a QR code.',
        'Opens the review page of your chosen platform at or above the threshold you set, and your private feedback form below it.',
        'Collects private feedback in your panel and e-mails you about every 1–3 star piece of feedback.',
        'Drafts replies with Pulse AI; a feedback draft goes nowhere until you send it, and automatic replies to Google reviews only run if you turn them on.',
      ],
    },
    doesNot: {
      title: 'What Buaze does not do',
      items: [
        'Does not delete, hide or change reviews.',
        'Does not write fake reviews or have them written.',
        'Offers no discount, gift or reward for a review.',
        'Does not post reviews to public platforms on a customer’s behalf.',
        'Does not send replies that ask a customer to change or delete their review; replies with such wording are blocked.',
      ],
    },
    flowTitle: 'The flow, step by step',
    flowLead: 'What happens from the moment a customer scans the QR code until their feedback reaches your panel.',
    flow: [
      {
        title: 'Scans the QR code',
        body: 'The customer scans the QR code on the table, bill or door with their phone; no app download, no account.',
      },
      {
        title: 'Gives a rating',
        body: 'The first screen is the rating screen. The customer gives between 1 and 5 stars.',
      },
      {
        title: 'At or above the threshold, the review page opens',
        body: 'If the rating is at or above the threshold you set (5 stars by default, or 4 if you prefer), your chosen platform’s review page opens. The customer writes the review there, with their own account.',
      },
      {
        title: 'Below the threshold, your private form opens',
        body: 'If the rating is below the threshold, the customer writes to you privately. This screen has no link to the review page; the customer can still find your business on the platform and write there.',
      },
      {
        title: 'The feedback reaches your panel',
        body: 'Private feedback lands in your panel, and every 1–3 star piece of feedback triggers an e-mail to you. If the customer left an e-mail address, you reply by e-mail.',
      },
    ],
    dutiesTitle: 'What to watch out for as a business',
    dutiesLead:
      'Buaze is a tool. Following Google’s rules and managing your Google Business Profile is the business’s responsibility.',
    duties: [
      'Show the QR code to all your customers; do not hand it only to customers who seem happy.',
      'Do not give discounts, free items or gifts for reviews. A thank-you coupon you show in a survey goes to people who complete the survey and must not be tied to a public review.',
      'Do not have staff, family or friends write reviews.',
      'Do not ask customers to change or delete their review.',
      'Process personal data in line with KVKK. Buaze forms show a notice and an explicit consent box. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box.',
    ],
    faqTitle: 'About Google’s rules and Buaze',
    faqs: [
      {
        q: 'Does Buaze delete or hide reviews?',
        a: 'No. Buaze cannot delete, hide or change reviews on public platforms. Customers write their reviews directly on Google or the platform you chose, with their own account.',
      },
      {
        q: 'Can a customer who rates below the threshold post on Google?',
        a: 'Yes. Buaze does not stop anyone from writing a review; the customer can find your business on Google and post there. After a rating below the threshold, the QR flow opens your private form, not the review page.',
      },
      {
        q: 'What does the threshold change?',
        a: 'The threshold sets the rating at which the review page opens; below it, your private form opens. You choose 4 or 5 stars in the panel; the default is 5 stars. Google does not allow asking only happy customers for reviews, so keep the rules above in mind when you choose it.',
      },
      {
        q: 'Does Buaze offer coupons or discounts for reviews?',
        a: 'No. Buaze has no reward feature tied to reviews. You can show an optional thank-you coupon in a survey; it is shown only to people who complete the survey and must not be tied to a public review.',
      },
      {
        q: 'Does Pulse AI change customer reviews?',
        a: 'No. Pulse AI only drafts your reply; it never touches what the customer wrote. You edit the draft and send it; automatic replies to Google reviews only run if you turn them on. To prepare the draft, ' + DATA_COPY.aiSent.en + '.',
      },
      {
        q: 'Is Buaze a Google partner?',
        a: 'No. Buaze is independent software; it is not a Google partner and is not endorsed by Google. The Google name is used only to describe the service.',
      },
      {
        q: 'How is customer data processed?',
        a: 'Forms show a KVKK notice and an explicit consent box. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box. IP addresses are anonymised after 90 days. ' + DATA_COPY.hosting.en,
      },
    ],
    ctaTitle: 'Try the flow in your own business',
    crumb: 'Google review rules',
  },
} as const;

export default async function GoogleCompliancePage({ params }: { params: Promise<{ locale: Locale }> }) {
  const locale = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = COPY[locale];
  const jsonLd = buildPageGraph({
    locale,
    path: '/google-compliance',
    name: copy.title,
    description: META[locale].description,
    photo: 'yorum-linki',
    crumbs: [{ name: copy.crumb }],
    faqs: copy.faqs,
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={locale} />
      <main id="main-content">
        <PhotoHero locale={locale} crumbs={[{ label: copy.crumb }]} title={copy.title} lead={copy.lead} photo="yorum-linki" titleId="gc-title">
          <div className="rt-btn-group">
            <a href="#akis" className="rt-btn rt-btn--solid">
              {copy.heroPrimary}
            </a>
            <a href="#sss" className="rt-btn rt-btn--outline">
              {copy.heroSecondary}
            </a>
          </div>
        </PhotoHero>

        {/* Google's rules, summarised */}
        <section aria-labelledby="gc-rules-title" className="py-[72px] lg:py-[112px]">
          <div className="rt-container">
            <FeatureSectionHeading id="gc-rules-title" title={copy.rulesTitle} lead={copy.rulesLead} />
            <ul className="rt-ruled rt-ruled--2 mt-12 lg:mt-16">
              {copy.rules.map((rule) => (
                <li key={rule.title}>
                  <h3>{rule.title}</h3>
                  <p>{rule.body}</p>
                </li>
              ))}
            </ul>
            <p className="rt-answer__note max-w-[760px] text-[17px] leading-[28px]">
              {copy.rulesNote}{' '}
              <a href={POLICY_URL[locale]} target="_blank" rel="noopener noreferrer" className="rt-link">
                {copy.policyLink}
              </a>
            </p>
          </div>
        </section>

        {/* What Buaze does and does not do */}
        <section aria-labelledby="gc-role-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="gc-role-title" title={copy.roleTitle} />
            <div className="rt-vs mt-12 lg:mt-16">
              {[copy.does, copy.doesNot].map((group, i) => (
                <div key={group.title} data-on={i === 0 ? 'true' : undefined}>
                  <h3 className="rt-t-h3">{group.title}</h3>
                  <ul className="rt-lines">
                    {group.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* The customer flow, with the same flow as a sample screen (§51 D1) */}
        <section id="akis" aria-labelledby="gc-flow-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <FeatureSectionHeading id="gc-flow-title" title={copy.flowTitle} lead={copy.flowLead} />
            <div className="rt-duo rt-duo--even mt-12 !items-start lg:mt-16">
              <ol className="rt-ol">
                {copy.flow.map((step, i) => (
                  <li key={step.title} id={`step-${i + 1}`}>
                    <div>
                      <h3 className="rt-t-h5">{step.title}</h3>
                      <p className="rt-t-muted mt-1 text-[16px] leading-[26px]">{step.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="lg:sticky lg:top-28">
                <ProductScene figure="qr-flow" lang={locale} />
              </div>
            </div>
          </div>
        </section>

        {/* The business's part */}
        <section aria-labelledby="gc-duties-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container rt-answer">
            <div className="rt-faq__aside">
              <h2 id="gc-duties-title" className="rt-t-h2">
                {copy.dutiesTitle}
              </h2>
              <p className="rt-t-muted">{copy.dutiesLead}</p>
            </div>
            <ul className="rt-lines !mt-0">
              {copy.duties.map((duty) => (
                <li key={duty}>{duty}</li>
              ))}
            </ul>
          </div>
        </section>

        <FeatureFaqSection id="sss" locale={locale} title={copy.faqTitle} items={copy.faqs} />

        <div className="h-10 lg:h-16" />
        <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
      </main>
      <MarketingFooter locale={locale} />
    </div>
  );
}
