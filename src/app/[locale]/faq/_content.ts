import { SUPPORT_EMAIL, SUPPORT_HOURS } from '@/lib/company-constants';

/**
 * The /faq questions, in groups. Read by the page (visible list + FAQPage
 * JSON-LD) and by /llms-full.txt, so the answer an AI system quotes is the
 * one on the page. Every answer is checked against the code; change it here
 * when the product changes.
 */

type Lang = 'tr' | 'en';

export interface FaqItem {
  q: string;
  /** Plain text: the same string goes into the FAQPage JSON-LD. */
  a: string;
  /** Navigation under the answer, not part of it. */
  links?: ReadonlyArray<{ href: string; label: string }>;
}

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

export function buildFaqGroups(lang: Lang): FaqGroup[] {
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
            a: 'Buaze 10 platformu destekler: Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare. Bu platformlardaki yorum sayfalarınızın bağlantılarını panele eklersiniz; varsayılan bir platform belirler, isterseniz bir QR kodu tek bir platforma sabitlersiniz. Buaze bu platformlardaki yorumları panele aktarmaz ve onlara yanıt vermez.',
            links: [{ href: p('/integrations'), label: 'Platform bağlantıları' }],
          },
          {
            q: 'Google yorumlarını panelden yanıtlayabilir miyim?',
            a: "Şu an hayır. Google yorumlarına panelden yanıt verme, Google'ın erişim onayına bağlıdır ve genel kullanıma açık değildir. Panelde Google puanınızı, yorum sayınızı, Google'ın gösterdiği en fazla 5 yorumu ve 6 maddelik profil kontrol listesini görebilirsiniz; bunun için Google hesabıyla giriş yapmanız gerekmez.",
          },
        ],
      },
      {
        id: 'setup',
        title: 'Kurulum ve kullanım',
        items: [
          {
            q: 'Kurulum nasıl yapılır?',
            a: "Kurulum tek ekrandır: işletmenizi Google'da adıyla bulup seçersiniz (kaydınız yoksa elle yazarsınız) ve ilk QR kodunuz hazır olur. Google kaydınızı seçtiğinizde Buaze resmi yorum bağlantınızı da oluşturur; ilk QR kodunuz PDF ve PNG olarak e-postanıza gelir. Teknik bilgi gerekmez.",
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
            a: '1–3 yıldızlık her yeni geri bildirimde e-posta uyarısı, isterseniz telefon bildirimi alırsınız; panelde de bildirim görünür. Geri bildirim gelen haftalarda her pazartesi haftalık özet e-postası gelir. İki e-postayı da ayarlardan kapatabilirsiniz.',
          },
          {
            q: 'Pulse AI yanıtları kendisi gönderir mi?',
            a: 'Geri bildirimlere kendiliğinden yanıt gitmez. Pulse AI, siz istediğinizde geri bildirim için 2–4 cümlelik bir yanıt taslağı hazırlar; sıcak, resmi veya özür dileyen tonu siz seçersiniz. Taslağı düzenler ve kendiniz gönderirsiniz. Google yorumlarına otomatik yanıt ise yalnız siz açarsanız çalışır ve Google’ın erişim onayına bağlıdır. Taslak hazırlamak için geri bildirim metni yapay zekâ sağlayıcısına (Anthropic, yedek olarak OpenAI) gönderilir.',
            links: [{ href: p('/features/pulse-ai'), label: 'Pulse AI' }],
          },
          {
            q: 'Müşteriye nasıl yanıt veririm?',
            a: '1–3 yıldızlık geri bildirimde müşteri e-posta adresini bıraktıysa yanıtınızı gelen kutusundan e-postayla gönderirsiniz. 4 ve 5 yıldızlık ya da e-posta bırakılmayan geri bildirime panelden yanıt yazılmaz. Her yanıt gönderilmeden önce otomatik bir kontrolden geçer: tehdit, hakaret veya kişisel veri içeren yanıtlar gönderilmez.',
          },
        ],
      },
      {
        id: 'pricing',
        title: 'Fiyat ve abonelik',
        items: [
          {
            q: 'Ücretsiz deneme var mı, kredi kartı gerekir mi?',
            a: '14 gün ücretsiz deneyebilirsiniz; kayıt sırasında kredi kartı istenmez ve denemede Premium paketindeki her şey açıktır. Deneme bitince Standart ya da Premium paketini seçersiniz. Ödeme yapmazsanız hesabınız kapanmaz: işletmeleriniz, değerlendirme QR kodlarınız ve uyarılar ücretsiz çalışmaya devam eder, verileriniz silinmez.',
          },
          {
            q: 'Fiyatlandırma nasıl işliyor?',
            a: `İki paket vardır: Standart (dijital menü, mesai takibi, anketler, 10 yorum platformu) ve Premium (bunlara ek olarak sadakat kartı ve yapay zekâ özellikleri). Her paket bir işletmeyi kapsar, ek işletmeler aylık ücretle eklenir. Güncel fiyatlar Fiyatlandırma sayfasındadır; kartla ödeme Türk lirası olarak PayNKolay üzerinden alınır ve her ödeme bir ay ya da bir yıl açar. Kurumsal faturalama için ${SUPPORT_EMAIL} adresine yazabilirsiniz.`,
            links: [{ href: p('/pricing'), label: 'Fiyatlandırma' }],
          },
          {
            q: 'Aboneliğimi nasıl iptal ederim?',
            a: "Kartla ödenen paketlerde otomatik çekim yoktur; her ödeme bir ay ya da bir yıl açar. Devam etmek istemezseniz yeni ödeme yapmamanız yeterlidir: dönem bitince hesabınız tüm işletmelerinizle ücretsiz kullanımda devam eder; menü, mesai takibi ve paketle gelen diğer özellikler kapanır. Verileriniz silinmez. İade koşulları İade ve İptal Politikası'nda yer alır.",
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
            q: 'Personelin giriş çıkışını QR kodla takip edebilir miyim?',
            a: 'Evet. Kapıya bir kez yazdırdığınız QR kodu asarsınız; personel girerken ve çıkarken kendi telefonuyla okutur. Düğmeye dokunulunca telefonun yeri bir kez kapının yeriyle karşılaştırılır ve saklanmaz. Geç kalanları, eksik çıkışları ve çalışma sürelerini panelde ve pazartesi gelen haftalık e-postada görürsünüz. Mesai takibi 14 günlük denemede açıktır ve her pakette vardır, personel başına ücret alınmaz; bordro hesaplamaz.',
            links: [{ href: p('/features/attendance'), label: 'Mesai takibi' }],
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
          a: 'Buaze supports 10 platforms: Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare. You add the links to your review pages on these platforms in the panel, set a default one and, if you like, pin a QR code to a single platform. Buaze does not import reviews from these platforms or reply to them.',
          links: [{ href: p('/integrations'), label: 'Platform links' }],
        },
        {
          q: 'Can I reply to Google reviews from the panel?',
          a: "Not at the moment. Replying to Google reviews from the panel depends on Google's access approval and is not generally available. In the panel you can see your Google rating, review count, up to 5 reviews that Google returns and a 6-item profile checklist, without signing in with Google.",
        },
      ],
    },
    {
      id: 'setup',
      title: 'Setup and everyday use',
      items: [
        {
          q: 'How does setup work?',
          a: 'Setup is a single screen: find your business on Google by name and pick it (or type it in if it has no listing), and your first QR code is ready. Picking your Google listing also creates your official review link, and the first QR code arrives by e-mail as PDF and PNG. No technical skills are needed.',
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
          a: 'Every new piece of 1–3 star feedback triggers an e-mail alert, a phone notification if you turn it on and a notification in the panel. In weeks with feedback, a weekly summary e-mail arrives every Monday. You can switch off both e-mails in settings.',
        },
        {
          q: 'Does Pulse AI send replies on its own?',
          a: 'Not to feedback. When you ask, Pulse AI drafts a 2–4 sentence reply to a piece of feedback, in the warm, formal or apologetic tone you choose. You edit the draft and send it yourself. Automatic replies to Google reviews only run if you turn them on, and they need Google’s access approval. To create a draft, the feedback text is sent to an AI provider (Anthropic, with OpenAI as a backup).',
          links: [{ href: p('/features/pulse-ai'), label: 'Pulse AI' }],
        },
        {
          q: 'How do I reply to a customer?',
          a: 'On 1–3 star feedback where the customer left an e-mail address, you send your reply by e-mail from the inbox. Feedback with 4 or 5 stars, or without an e-mail address, is not answered from the panel. Every reply goes through an automatic check before it is sent: replies that contain threats, insults or personal data are not sent.',
        },
      ],
    },
    {
      id: 'pricing',
      title: 'Pricing and subscription',
      items: [
        {
          q: 'Is there a free trial, and do I need a credit card?',
          a: 'You can try Buaze free for 14 days; no credit card is required at sign-up and everything in Premium is on during the trial. When it ends you choose Standard or Premium. If you do not pay, your account is not closed: your businesses, rating QR codes and alerts keep working for free, and your data is not deleted.',
        },
        {
          q: 'How does pricing work?',
          a: `There are two plans: Standard (digital menu, staff hours, surveys, 10 review platforms) and Premium (all of that plus the loyalty card and the AI features). Each plan covers one business, and further businesses are added for a monthly price. Current prices are on the Pricing page; card payments are taken in Turkish lira through PayNKolay and each payment opens one month or one year. For invoiced billing, write to ${SUPPORT_EMAIL}.`,
          links: [{ href: p('/pricing'), label: 'Pricing' }],
        },
        {
          q: 'How do I cancel my subscription?',
          a: 'Plans paid by card are never charged automatically; each payment opens one month or one year. If you do not want to continue, simply do not pay again: when the period ends your account continues with free use and all your businesses; the menu, staff hours and the other features that come with a plan turn off. Your data is not deleted. Refund terms are in the Refund and Cancellation Policy.',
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
          q: 'Can I track when my staff come and go with a QR code?',
          a: 'Yes. You print one QR code and put it by the door; staff scan it with their own phone on the way in and out. When they tap the button, the phone’s position is compared with the door once and not stored. Late arrivals, missing check-outs and hours worked are in the panel and in a weekly e-mail on Monday. Staff hours are on during the 14-day trial and are in every plan, with no fee per person; they do not calculate payroll.',
          links: [{ href: p('/features/attendance'), label: 'Staff hours' }],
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
