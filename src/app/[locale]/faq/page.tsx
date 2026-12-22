import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import FaqList from '@/components/marketing/commercial/FaqList';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata } from '@/lib/seo/page';
import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';
import type { Locale } from '@/lib/translations';

/**
 * /faq — grouped questions about the product as it works today. Every answer
 * is checked against the code (review flow with the owner's 4★/5★ threshold,
 * link-only platforms, TL card payments + 14-day trial, team roles, KVKK). The
 * FAQPage JSON-LD is built from the same arrays as the visible questions.
 * Static: no headers()/cookies()/searchParams (CLAUDE.md §35.12.3).
 */

export const revalidate = 3600;

type Lang = 'tr' | 'en';

interface FaqItem {
  q: string;
  /** Plain text: the same string goes into the FAQPage JSON-LD. */
  a: string;
  /** Navigation under the answer, not part of it. */
  links?: ReadonlyArray<{ href: string; label: string }>;
}

interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const META = {
  tr: {
    title: 'Sık sorulan sorular: kurulum, yorum akışı ve fiyat',
    description:
      'Buaze hakkında sık sorulan sorular: QR yorum akışı, kurulum, platform bağlantıları, fiyat ve 14 günlük ücretsiz deneme, ekip rolleri, KVKK ve destek.',
  },
  en: {
    title: 'FAQ: setup, the review flow, pricing and data',
    description:
      'Common questions about Buaze: the QR review flow, setup, platform links, pricing and the 14-day free trial, team roles, data protection and support.',
  },
} as const;

function buildGroups(lang: Lang): FaqGroup[] {
  const p = (path: string) => `/${lang}${path}`;

  if (lang === 'tr') {
    return [
      {
        id: 'review-flow',
        title: 'Yorum akışı ve platformlar',
        items: [
          {
            q: 'Müşteri QR kodu okuttuğunda ne olur?',
            a: 'Müşteri QR kodu okutur ve 1 ile 5 yıldız arasında puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda (varsayılan 5 yıldız) seçtiğiniz platformun yorum sayfası açılır. Eşiğin altındaki puanlarda müşteri önce size özel geri bildirim yazabilir; herkese açık yorum bağlantısı aynı ekranda görünür.',
          },
          {
            q: 'Eşiği nasıl değiştiririm?',
            a: 'Eşiği panelden 4 ya da 5 yıldız olarak seçersiniz; varsayılan değer 5 yıldızdır. Eşik yalnızca hangi puanlarda yorum sayfasının doğrudan açılacağını belirler. Herkese açık yorum bağlantısı her puanda gösterilir.',
          },
          {
            q: 'Buaze yorumlara müdahale eder mi?',
            a: "Hayır. Buaze yorum silmez, gizlemez veya değiştirmez; sahte yorum yazmaz ve yazdırmaz. Yorum karşılığında indirim, hediye veya ödül de sunmaz. Google'ın yorum kurallarını ayrı bir sayfada ayrıntılı olarak anlatıyoruz.",
            links: [{ href: p('/google-compliance'), label: 'Google yorum kuralları ve Buaze' }],
          },
          {
            q: 'Yemeksepeti, Getir ve diğer platformlarla nasıl çalışır?',
            a: 'Buaze 10 platformu destekler: Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare. Bu platformlardaki yorum sayfalarınızın bağlantılarını panele eklersiniz; QR kodu oluştururken hangi platformun açılacağını seçebilir ya da varsayılan bir platform belirleyebilirsiniz. Buaze bu platformlardaki yorumları panele aktarmaz ve onlara yanıt vermez.',
            links: [{ href: p('/integrations'), label: 'Platform bağlantıları' }],
          },
          {
            q: 'Google yorumlarını panelden yanıtlayabilir miyim?',
            a: "Şu an hayır. Google yorumlarına panelden yanıt verme, Google'ın erişim onayına bağlıdır ve genel kullanıma açık değildir. Google Yorumları sayfasında Google puanınızı, yorum sayınızı, Google'ın gösterdiği en fazla 5 yorumu ve 6 maddelik profil kontrol listesini görebilirsiniz; bunun için Google hesabıyla giriş yapmanız gerekmez.",
          },
        ],
      },
      {
        id: 'setup',
        title: 'Kurulum ve kullanım',
        items: [
          {
            q: 'Kurulum nasıl yapılır?',
            a: "Kurulum üç kısa adımdır: işletmenizi Google'da adıyla bulup seçersiniz (kaydınız yoksa elle yazarsınız), sektörünüzü onaylarsınız ve ilk QR kodunuz hazır olur. Google kaydınızı seçtiğinizde Buaze resmi yorum bağlantınızı da oluşturur; ilk QR kodunuz PDF ve PNG olarak e-postanıza gelir. Teknik bilgi gerekmez.",
          },
          {
            q: 'Hangi cihazlarda çalışır?',
            a: 'Müşterinin QR kod okutabilen bir telefonu olması yeterli; uygulama indirmesi gerekmez. Panel web tabanlıdır, bilgisayarda ve telefon tarayıcısında çalışır. Ayrı bir iOS veya Android uygulaması yoktur.',
          },
          {
            q: 'QR kodlarını nasıl oluştururum?',
            a: 'Panelden istediğiniz kadar QR kodu oluşturabilirsiniz. İsterseniz masa veya oda etiketi ekler, açılacak platformu sabitler, 6 hazır renkten birini ya da marka renginizi seçersiniz. QR kodunu PNG olarak indirir ya da masa üçgeni, masa kartı, çıkartma ve adisyon kartı olarak yazdırırsınız. QR kodu sizin Buaze sayfanızı açtığı için yorum bağlantılarınızı sonradan değiştirdiğinizde yeniden basmanız gerekmez.',
          },
          {
            q: 'Buaze hangi dillerde kullanılabilir?',
            a: 'Panel, müşteri formu ve e-postalar Türkçe ve İngilizcedir. Müşteri formu tarayıcının diline göre Türkçe ya da İngilizce açılır; Pulse AI yanıt taslakları da bu iki dilde hazırlanır.',
          },
        ],
      },
      {
        id: 'replies',
        title: 'Geri bildirim ve yanıtlar',
        items: [
          {
            q: 'Düşük puanlı geri bildirimlerden nasıl haberdar olurum?',
            a: '1–3 yıldızlık her yeni geri bildirimde e-posta uyarısı, isterseniz telefon bildirimi alırsınız; panelde de bildirim görünür. Her pazartesi haftalık özet e-postası gelir. İki e-postayı da ayarlardan kapatabilirsiniz.',
          },
          {
            q: 'Pulse AI yanıtları kendisi gönderir mi?',
            a: 'Hayır. Pulse AI, siz istediğinizde geri bildirim için 2–4 cümlelik bir yanıt taslağı hazırlar; sıcak, resmi veya özür dileyen tonu siz seçersiniz. Taslağı düzenler ve onaylarsınız; hiçbir yanıt siz onaylamadan gönderilmez. Taslak hazırlamak için geri bildirim metni yapay zekâ sağlayıcısına (Anthropic, yedek olarak OpenAI) gönderilir.',
            links: [{ href: p('/features/pulse-ai'), label: 'Pulse AI' }],
          },
          {
            q: 'Müşteriye nasıl yanıt veririm?',
            a: 'Müşteri e-posta adresini bıraktıysa yanıtınızı gelen kutusundan e-postayla gönderirsiniz; e-posta bırakılmayan geri bildirime yanıt yazılmaz. Her yanıt gönderilmeden önce otomatik bir kontrolden geçer: tehdit, hakaret veya kişisel veri içeren yanıtlar gönderilmez.',
          },
        ],
      },
      {
        id: 'pricing',
        title: 'Fiyat ve abonelik',
        items: [
          {
            q: 'Ücretsiz deneme var mı, kredi kartı gerekir mi?',
            a: '14 gün ücretsiz deneyebilirsiniz; kayıt sırasında kredi kartı istenmez ve deneme süresince tüm modüller açıktır. Deneme bitince hesabınız ücretsiz Genel pakette devam eder (işletmeleriniz açık kalır, yalnız Google yönlendirmesi); menü, Pulse AI, sadakat kartı gibi modülleri tek tek aylık ücretle eklersiniz. Yeni işletme eklemek ücretlidir. Verileriniz silinmez.',
          },
          {
            q: 'Fiyatlandırma nasıl işliyor?',
            a: `Güncel planlar ve fiyatlar Fiyatlandırma sayfasında yer alır; kartla ödeme Türk lirası olarak PayNKolay üzerinden alınır ve her ödeme bir ay ya da bir yıl açar. Kurumsal faturalama için ${SUPPORT_EMAIL} adresine yazabilirsiniz.`,
            links: [{ href: p('/pricing'), label: 'Fiyatlandırma' }],
          },
          {
            q: 'Aboneliğimi nasıl iptal ederim?',
            a: "Kartla ödenen paketlerde otomatik çekim yoktur; her ödeme bir ay ya da bir yıl açar. Devam etmek istemezseniz yeni ödeme yapmamanız yeterlidir: dönem bitince modülleriniz kapanır ve hesabınız ücretsiz Genel pakette, tüm işletmelerinizle devam eder. Verileriniz silinmez. İade koşulları İade ve İptal Politikası'nda yer alır.",
            links: [{ href: p('/iade-iptal-politikasi'), label: 'İade ve İptal Politikası' }],
          },
        ],
      },
      {
        id: 'team',
        title: 'Ekip ve birden çok işletme',
        items: [
          {
            q: 'Ekip arkadaşlarımı nasıl eklerim?',
            a: 'Hesabım → Ekip ve roller bölümünden e-postayla davet gönderirsiniz; davet 7 gün geçerlidir. Her kişiye yönetici, personel veya görüntüleyici rolü verir ve hangi işletmelere erişebileceğini seçersiniz. Görüntüleyiciler değişiklik yapamaz.',
          },
          {
            q: 'Birden çok işletmeyi tek hesaptan yönetebilir miyim?',
            a: 'Evet. İşletme seçiciyle işletmeleriniz arasında geçiş yaparsınız. İşletmeler tablosunda her işletmenin son 30 gündeki yorum sayısını, puanını, bekleyen düşük puanlarını ve bağlantı durumunu yan yana görürsünüz.',
          },
        ],
      },
      {
        id: 'data',
        title: 'Veri ve destek',
        items: [
          {
            q: 'Müşteri verileri nasıl işleniyor?',
            a: "Müşteri formunda KVKK aydınlatma onayı alınır. Geri bildirim formu kampanya izni istemez; anket ve sadakat kartında kampanya izni ayrı ve işaretsiz bir kutudur. IP adresleri 90 gün sonra anonimleştirilir. Veritabanı AB'de (Frankfurt) çalışır; bazı alt işleyiciler ABD'dedir ve Veri İşleyici Sözleşmesi'nde listelenir. Pulse AI taslakları için geri bildirim metni yapay zekâ sağlayıcımıza (Anthropic, yedek olarak OpenAI) gönderilir.",
            links: [
              { href: p('/kvkk'), label: 'KVKK Aydınlatma Metni' },
              { href: p('/veri-isleyici-sozlesmesi'), label: 'Veri İşleyici Sözleşmesi' },
            ],
          },
          {
            q: 'Verilerimi indirebilir veya hesabımı silebilir miyim?',
            a: 'Evet. Hesap verilerinizi panelden JSON dosyası olarak indirebilirsiniz. Hesabınızı silerseniz 30 gün içinde geri alabilirsiniz; bu süre dolunca hesabınız kalıcı olarak silinir.',
          },
          {
            q: 'Destek ekibine nasıl ulaşırım?',
            a: `${SUPPORT_EMAIL} adresine Türkçe ya da İngilizce yazabilir veya İletişim sayfasındaki formu kullanabilirsiniz. ${SUPPORT_HOURS.tr}`,
            links: [
              { href: p('/contact'), label: 'İletişim' },
              { href: p('/help'), label: 'Yardım merkezi' },
            ],
          },
        ],
      },
    ];
  }

  return [
    {
      id: 'review-flow',
      title: 'The review flow and platforms',
      items: [
        {
          q: 'What happens when a customer scans the QR code?',
          a: "The customer scans the QR code and gives a rating from 1 to 5 stars. At or above the threshold you set (5 stars by default), your chosen platform's review page opens. Below it, the customer can first send you private feedback; the public review link is shown on the same screen.",
        },
        {
          q: 'How do I change the threshold?',
          a: 'You set the threshold in the panel to 4 or 5 stars; the default is 5 stars. It only decides at which ratings the review page opens directly. The public review link is shown at every rating.',
        },
        {
          q: 'Does Buaze interfere with reviews?',
          a: "No. Buaze does not delete, hide or edit reviews, and it does not write fake reviews or have them written. It offers no discount, gift or reward in exchange for a review either. We explain Google's review rules in detail on a separate page.",
          links: [{ href: p('/google-compliance'), label: "Google's review rules and Buaze" }],
        },
        {
          q: 'How does it work with Yemeksepeti, Getir and other platforms?',
          a: 'Buaze supports 10 platforms: Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare. You add the links to your review pages on these platforms in the panel, and when you create a QR code you can choose which platform opens or set a default one. Buaze does not import reviews from these platforms or reply to them.',
          links: [{ href: p('/integrations'), label: 'Platform links' }],
        },
        {
          q: 'Can I reply to Google reviews from the panel?',
          a: "Not at the moment. Replying to Google reviews from the panel depends on Google's access approval and is not generally available. On the Google Reviews page you can see your Google rating, review count, up to 5 reviews that Google returns and a 6-item profile checklist, without signing in with Google.",
        },
      ],
    },
    {
      id: 'setup',
      title: 'Setup and everyday use',
      items: [
        {
          q: 'How does setup work?',
          a: 'Setup is three short steps: find your business on Google by name and pick it (or type it in if it has no listing), confirm your industry, and your first QR code is ready. Picking your Google listing also creates your official review link, and the first QR code arrives by e-mail as PDF and PNG. No technical skills are needed.',
        },
        {
          q: 'Which devices does it work on?',
          a: 'The customer only needs a phone that can scan a QR code; there is no app to download. The panel is web-based and works in desktop and mobile browsers. There is no separate iOS or Android app.',
        },
        {
          q: 'How do I create QR codes?',
          a: "You can create as many QR codes as you need in the panel. Optionally add a table or room label, pin the platform that opens, and pick one of 6 preset colours or your brand colour. Download the QR code as a PNG, or print it as a table tent, table card, sticker or bill card. Because the QR code opens your Buaze page, you don't need to reprint it when you change your review links later.",
        },
        {
          q: 'Which languages does Buaze support?',
          a: 'The panel, the customer form and the e-mails are in Turkish and English. The customer form opens in Turkish or English based on the browser language, and Pulse AI reply drafts are written in either language.',
        },
      ],
    },
    {
      id: 'replies',
      title: 'Feedback and replies',
      items: [
        {
          q: 'How do I hear about low ratings?',
          a: 'Every new piece of 1–3 star feedback triggers an e-mail alert, a phone notification if you turn it on and a notification in the panel. A weekly summary e-mail arrives every Monday. You can switch off both e-mails in settings.',
        },
        {
          q: 'Does Pulse AI send replies on its own?',
          a: 'No. When you ask, Pulse AI drafts a 2–4 sentence reply to a piece of feedback, in the warm, formal or apologetic tone you choose. You edit and approve the draft; nothing is sent without your approval. To create a draft, the feedback text is sent to an AI provider (Anthropic, with OpenAI as a backup).',
          links: [{ href: p('/features/pulse-ai'), label: 'Pulse AI' }],
        },
        {
          q: 'How do I reply to a customer?',
          a: 'If the customer left an e-mail address, you send your reply by e-mail from the inbox; feedback without an e-mail address cannot be replied to. Every reply goes through an automatic check before it is sent: replies that contain threats, insults or personal data are not sent.',
        },
      ],
    },
    {
      id: 'pricing',
      title: 'Pricing and subscription',
      items: [
        {
          q: 'Is there a free trial, and do I need a credit card?',
          a: 'You can try Buaze free for 14 days; no credit card is required at sign-up and every module is on during the trial. When the trial ends your account continues on the free General plan (your businesses stay open, links to Google only); you add modules such as the menu, Pulse AI and the loyalty card one by one for a monthly price. Adding a new business is paid. Your data is not deleted.',
        },
        {
          q: 'How does pricing work?',
          a: `Current plans and prices are on the Pricing page; card payments are taken in Turkish lira through PayNKolay and each payment opens one month or one year. For invoiced billing, write to ${SUPPORT_EMAIL}.`,
          links: [{ href: p('/pricing'), label: 'Pricing' }],
        },
        {
          q: 'How do I cancel my subscription?',
          a: 'Plans paid by card are never charged automatically; each payment opens one month or one year. If you do not want to continue, simply do not pay again: when the period ends your modules turn off and your account continues on the free General plan with all your businesses. Your data is not deleted. Refund terms are in the Refund and Cancellation Policy.',
          links: [{ href: p('/iade-iptal-politikasi'), label: 'Refund and Cancellation Policy' }],
        },
      ],
    },
    {
      id: 'team',
      title: 'Teams and multiple businesses',
      items: [
        {
          q: 'How do I add teammates?',
          a: 'Send an e-mail invitation from Account → Team & roles; invitations are valid for 7 days. Give each person a manager, staff or viewer role and choose which businesses they can access. Viewers cannot make changes.',
        },
        {
          q: 'Can I manage several businesses from one account?',
          a: "Yes. You switch between your businesses with the business switcher. The businesses table shows each one's review count and rating for the last 30 days, pending low ratings and link health side by side.",
        },
      ],
    },
    {
      id: 'data',
      title: 'Data and support',
      items: [
        {
          q: 'How is customer data handled?',
          a: "The customer form asks for consent under KVKK, Turkey's data protection law. The feedback form does not ask for marketing consent; surveys and the loyalty card ask for it in a separate, unticked box. IP addresses are anonymised after 90 days. The database runs in the EU (Frankfurt); some sub-processors are in the US and are listed in the Data Processing Agreement. For Pulse AI drafts, the feedback text is sent to our AI provider (Anthropic, with OpenAI as a backup).",
          links: [
            { href: p('/privacy'), label: 'Privacy policy' },
            { href: p('/veri-isleyici-sozlesmesi'), label: 'Data Processing Agreement' },
          ],
        },
        {
          q: 'Can I export my data or delete my account?',
          a: 'Yes. You can download your account data as a JSON file from the panel. If you delete your account, you can undo it within 30 days; after that, the account is deleted permanently.',
        },
        {
          q: 'How do I reach support?',
          a: `Write to ${SUPPORT_EMAIL} in Turkish or English, or use the form on the Contact page. ${SUPPORT_HOURS.en}`,
          links: [
            { href: p('/contact'), label: 'Contact' },
            { href: p('/help'), label: 'Help center' },
          ],
        },
      ],
    },
  ];
}

const PAGE_COPY = {
  tr: {
    crumb: 'Sık sorulan sorular',
    h1: 'Buaze hakkında sık sorulan sorular',
    lead: 'Yorum akışı, kurulum, fiyatlar, ekip ve veriler hakkında en sık sorulan soruların yanıtları.',
    topicsLabel: 'Konular',
    ctaTitle: 'Yanıtını bulamadığınız bir soru mu var?',
    ctaBody: `${SUPPORT_EMAIL} adresine yazın ya da iletişim formunu kullanın. ${SUPPORT_HOURS.tr}`,
    ctaPrimary: 'İletişime geçin',
    ctaSecondary: 'Yardım merkezi',
  },
  en: {
    crumb: 'FAQ',
    h1: 'Frequently asked questions about Buaze',
    lead: 'Answers to the most common questions about the review flow, setup, pricing, teams and data.',
    topicsLabel: 'Topics',
    ctaTitle: "Didn't find your answer?",
    ctaBody: `Write to ${SUPPORT_EMAIL} or use the contact form. ${SUPPORT_HOURS.en}`,
    ctaPrimary: 'Contact us',
    ctaSecondary: 'Help center',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: '/faq', ...META[lang] });
}

export default async function FaqPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const lang: Lang = (await params).locale === 'en' ? 'en' : 'tr';
  const copy = PAGE_COPY[lang];
  const groups = buildGroups(lang);

  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/faq',
    name: copy.h1,
    description: META[lang].description,
    crumbs: [{ name: copy.crumb }],
    faqs: groups.flatMap((group) => group.items),
  });

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: copy.crumb }]} title={copy.h1} lead={copy.lead} titleId="faq-title">
          <nav aria-label={copy.topicsLabel}>
            <ul className="flex flex-wrap gap-x-8 gap-y-3">
              {groups.map((group) => (
                <li key={group.id}>
                  <a href={`#${group.id}`} className="rt-link-arrow">
                    {group.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </PageHead>

        <div className="rt-container grid gap-[72px] pb-[72px] lg:gap-[104px] lg:pb-[104px]">
          {groups.map((group) => (
            <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="rt-faq">
              <h2 id={`${group.id}-title`} className="rt-t-h2">
                {group.title}
              </h2>
              <FaqList
                idPrefix={group.id}
                items={group.items.map((item) => ({
                  q: item.q,
                  a: (
                    <>
                      {item.a}
                      {item.links?.map((link) => (
                        <span key={link.href} className="mt-3 block">
                          <Link href={link.href} className="rt-link-arrow">
                            {link.label}
                          </Link>
                        </span>
                      ))}
                    </>
                  ),
                }))}
              />
            </section>
          ))}
        </div>

        <section aria-labelledby="faq-cta-title" className="pb-[72px] lg:pb-[112px]">
          <div className="rt-container">
            <div className="rt-cta-panel">
              <h2 id="faq-cta-title" className="rt-t-h1">
                {copy.ctaTitle}
              </h2>
              <div className="rt-cta-panel__right">
                <p style={{ color: 'rgba(255,255,255,.82)' }}>{copy.ctaBody}</p>
                <div className="rt-btn-group">
                  <Link href={`/${lang}/contact`} className="rt-btn rt-btn--primary">
                    {copy.ctaPrimary}
                  </Link>
                  <Link href={`/${lang}/help`} className="rt-btn rt-btn--ghost-white">
                    {copy.ctaSecondary}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
