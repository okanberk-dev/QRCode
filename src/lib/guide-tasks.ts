/**
 * Kılavuz (/dashboard/guide): what an owner wants to do, where it is in the
 * panel and which help article explains it. Pure data, client-safe
 * (tests/guide-tasks.test.ts checks that every article and page exists and
 * that TR and EN stay in step). Describe the product as it works today; when
 * a feature changes, change its line here together with the help article.
 */

export type GuideGroupId = 'setup' | 'daily' | 'results' | 'return' | 'account';

export interface GuideTask {
  id: string;
  /** Path under /<locale>/dashboard, or null when there is no page for it. */
  path: string | null;
  /** Help article slug (src/lib/help-articles.ts). */
  article: string | null;
  tr: { title: string; body: string; words?: string };
  en: { title: string; body: string; words?: string };
}

export interface GuideGroup {
  id: GuideGroupId;
  /** The tasks happen in this order (numbered); the others are a plain list. */
  ordered?: boolean;
  tr: { title: string; body?: string };
  en: { title: string; body?: string };
  tasks: GuideTask[];
}

export const GUIDE_GROUPS: readonly GuideGroup[] = [
  {
    id: 'setup',
    ordered: true,
    tr: { title: 'İlk kurulum', body: 'Bu üçü bitince müşterileriniz puan vermeye başlayabilir.' },
    en: { title: 'First setup', body: 'After these three, your customers can start rating.' },
    tasks: [
      {
        id: 'business',
        path: '/restaurants/new',
        article: 'first-restaurant-setup',
        tr: {
          title: 'İşletmenizi ekleyin',
          body: "Google'da adıyla arayın; ad, adres ve Google yorum sayfanız oradan gelir. Yeni şubeyi de aynı yerden eklersiniz.",
          words: 'şube restoran mağaza yeni ekle',
        },
        en: {
          title: 'Add your business',
          body: 'Search for it by name on Google; the name, address and Google review page come from there. New branches are added the same way.',
          words: 'branch location new add',
        },
      },
      {
        id: 'platforms',
        path: '/platforms',
        article: 'redirect-threshold',
        tr: {
          title: 'Yorum sayfalarını bağlayın',
          body: 'Google, Yemeksepeti, Tripadvisor… hangilerini kullanıyorsanız ekleyin. Yüksek puan verene hangisinin açılacağını da burada seçersiniz.',
          words: 'link bağlantı getir trendyol booking airbnb yönlendirme eşik yıldız',
        },
        en: {
          title: 'Connect your review pages',
          body: 'Add the ones you use: Google, Yemeksepeti, Tripadvisor and more. Here you also choose which one opens after a high rating.',
          words: 'link getir trendyol booking airbnb redirect threshold stars',
        },
      },
      {
        id: 'qr',
        path: '/qr?new=1',
        article: 'qr-placement-guide',
        tr: {
          title: 'QR kodunu oluşturup yerine koyun',
          body: 'Masa kartı, çıkartma ya da adisyon kabı kartı olarak yazdırın. Her noktaya ayrı etiket verirseniz hangisinin işe yaradığını görürsünüz.',
          words: 'karekod masa yazdır baskı kart çıkartma pdf indir',
        },
        en: {
          title: 'Create the QR code and put it in place',
          body: 'Print it as a table card, a sticker or a bill-holder card. Give every spot its own label to see which one works.',
          words: 'table print card sticker pdf download',
        },
      },
    ],
  },
  {
    id: 'daily',
    tr: { title: 'Her gün' },
    en: { title: 'Every day' },
    tasks: [
      {
        id: 'reply',
        path: '/feedbacks',
        article: 'handle-negative-feedback',
        tr: {
          title: 'Düşük puana yanıt vermek',
          body: "E-posta bırakan müşteriye Yorumlar'dan yazarsınız. Taslağı isterseniz Pulse AI hazırlar, siz onaylarsınız.",
          words: 'yorum şikayet cevap yanıtla yapay zeka şablon',
        },
        en: {
          title: 'Reply to a low rating',
          body: 'Write to customers who left an e-mail from Reviews. If you like, Pulse AI drafts the reply and you approve it.',
          words: 'review complaint answer ai template',
        },
      },
      {
        id: 'alerts',
        path: '/account?section=notifications',
        article: 'phone-notifications',
        tr: {
          title: 'Yeni yorumdan haberdar olmak',
          body: '1-3 yıldız gelince e-posta alırsınız. Telefonunuza bildirim de açabilirsiniz; haftalık özet her pazartesi gelir.',
          words: 'bildirim e-posta mail uyarı telefon rapor haftalık',
        },
        en: {
          title: 'Hear about new reviews',
          body: 'You get an e-mail for 1-3 stars. You can also turn on phone notifications; the weekly summary comes every Monday.',
          words: 'notification email alert phone report weekly',
        },
      },
      {
        id: 'google',
        path: '/google-profile',
        article: 'nearby-business-comparison',
        tr: {
          title: "Google'daki durumunuza bakmak",
          body: 'Puanınız, son yorumlar, profilinizde eksik kalanlar ve yakınınızdaki işletmeler tek sayfada.',
          words: 'google işletme profili puan harita rakip',
        },
        en: {
          title: 'Check how you look on Google',
          body: 'Your rating, latest reviews, what is missing from your profile and the businesses near you, on one page.',
          words: 'google business profile rating maps competitor',
        },
      },
      {
        id: 'attendance',
        path: '/attendance',
        article: 'staff-hours-setup',
        tr: {
          title: 'Personelin giriş çıkışını görmek',
          body: 'Personel kapıdaki kodu telefonuyla okutur. Kim içeride, kim gecikti ve haftalık toplamlar tek sayfada.',
          words: 'mesai vardiya planı fazla mesai puantaj geç kalma personel çalışma saati nfc',
        },
        en: {
          title: 'See when staff come and go',
          body: 'Staff scan the code at the door with their phone. Who is inside, who is late and the weekly totals are on one page.',
          words: 'attendance shift hours late staff check in out nfc',
        },
      },
    ],
  },
  {
    id: 'results',
    tr: { title: 'Sonuçları görmek' },
    en: { title: 'See results' },
    tasks: [
      {
        id: 'qr-report',
        path: '/qr',
        article: 'qr-point-report',
        tr: {
          title: 'Hangi QR puan getiriyor?',
          body: 'QR sayfasında her etiketin yanında kaç kez okutulduğu ve kaç puan getirdiği yazar.',
          words: 'masa okutma rapor performans tarama',
        },
        en: {
          title: 'Which QR brings ratings?',
          body: 'On the QR page, every label shows how often it was scanned and how many ratings it brought.',
          words: 'table scan report performance',
        },
      },
      {
        id: 'analytics',
        path: '/analytics',
        article: 'weekly-review-ritual',
        tr: {
          title: 'Yoğun saatler, puan değişimi, konular',
          body: 'Analitik, seçtiğiniz dönemi bir öncekiyle karşılaştırır. Raporu indirip ekibinizle paylaşabilirsiniz.',
          words: 'analiz grafik istatistik trend dönem',
        },
        en: {
          title: 'Busy hours, rating changes, topics',
          body: 'Analytics compares the period you pick with the one before. You can download the report and share it with your team.',
          words: 'chart statistics trend period',
        },
      },
      {
        id: 'branches',
        path: '/restaurants',
        article: 'multi-location-management',
        tr: {
          title: 'Şubeleri karşılaştırmak',
          body: 'İşletmeler tablosu her şubenin son 30 gününü yan yana koyar; şube raporu yazdırmaya hazırdır.',
          words: 'franchise zincir çok şubeli rapor tablo',
        },
        en: {
          title: 'Compare your branches',
          body: 'The businesses table puts the last 30 days of every branch side by side; the branch report is ready to print.',
          words: 'franchise chain multi location report table',
        },
      },
    ],
  },
  {
    id: 'return',
    tr: { title: 'Müşteriyi yeniden getirmek' },
    en: { title: 'Bring customers back' },
    tasks: [
      {
        id: 'loyalty',
        path: '/loyalty',
        article: 'loyalty-card-setup',
        tr: {
          title: 'Sadakat kartı açmak',
          body: 'Damga ya da puan kartı; müşteri uygulama indirmeden QR ile alır, siz kasada damga eklersiniz.',
          words: 'damga puan ödül nfc kart üye',
        },
        en: {
          title: 'Open a loyalty card',
          body: 'A stamp or points card customers get by QR without installing an app; you add stamps at the counter.',
          words: 'stamp points reward nfc card member',
        },
      },
      {
        id: 'menu',
        path: '/menu',
        article: 'menu-from-photo',
        tr: {
          title: 'Dijital menü hazırlamak',
          body: 'Basılı menünüzün fotoğrafını yükleyin; ürünler ve fiyatlar listeye dökülür, siz kontrol edip yayınlarsınız.',
          words: 'qr menü ürün fiyat fotoğraf kategori',
        },
        en: {
          title: 'Prepare a digital menu',
          body: 'Upload a photo of your printed menu; items and prices become a list you check and publish.',
          words: 'qr menu item price photo category',
        },
      },
      {
        id: 'surveys',
        path: '/surveys',
        article: 'customer-survey-setup',
        tr: {
          title: 'Kısa anket göndermek',
          body: 'Hazır şablondan başlayın, linki ya da QR kodunu paylaşın; yanıtlar panelde toplanır.',
          words: 'soru form memnuniyet tavsiye',
        },
        en: {
          title: 'Send a short survey',
          body: 'Start from a template and share the link or QR code; answers collect in the panel.',
          words: 'question form satisfaction recommend',
        },
      },
      {
        id: 'audits',
        path: '/audits',
        article: 'audit-center',
        tr: {
          title: 'Şube denetimi yapmak',
          body: 'Kontrol listesini hazırlayın, linki şubeye gönderin; sonuç puanıyla birlikte size döner.',
          words: 'denetim merkezi kontrol listesi hijyen test eğitim checklist',
        },
        en: {
          title: 'Audit a branch',
          body: 'Prepare a checklist and send the link to the branch; the result comes back with a score.',
          words: 'audit center checklist hygiene test training',
        },
      },
    ],
  },
  {
    id: 'account',
    tr: { title: 'Hesap ve ekip' },
    en: { title: 'Account and team' },
    tasks: [
      {
        id: 'team',
        path: '/account?section=team',
        article: 'invite-team-members',
        tr: {
          title: 'Ekip arkadaşı davet etmek',
          body: 'Yönetici, personel ya da yalnız görüntüleyen; hangi şubeleri göreceğini de siz seçersiniz.',
          words: 'davet rol yetki personel kullanıcı üye',
        },
        en: {
          title: 'Invite a teammate',
          body: 'Manager, staff or view only; you also choose which branches they see.',
          words: 'invite role permission staff user member',
        },
      },
      {
        id: 'modules',
        path: '/modules',
        article: 'plans-trial-upgrade',
        tr: {
          title: 'Modül eklemek ya da çıkarmak',
          body: 'Kullanmak istediklerinizi seçin, toplamı görün, tek ödemeyle açın. Genel paket ücretsizdir.',
          words: 'paket ücret fiyat ödeme deneme abonelik',
        },
        en: {
          title: 'Add or drop modules',
          body: 'Pick what you want to use, see the total and turn it on with one payment. The General plan is free.',
          words: 'plan price payment trial subscription',
        },
      },
      {
        id: 'billing',
        path: '/account?section=billing',
        article: 'invoices-cancelation',
        tr: {
          title: 'Fatura ve ödeme bilgileri',
          body: 'Geçmiş ödemeler, faturalar ve dönem bitiş tarihi. Kartınızdan kendiliğinden para çekilmez.',
          words: 'fatura iptal kart yenileme uzat',
        },
        en: {
          title: 'Invoices and payments',
          body: 'Past payments, invoices and the end date of your period. Your card is never charged by itself.',
          words: 'invoice cancel card renew extend',
        },
      },
      {
        id: 'privacy',
        path: null,
        article: 'kvkk-consent-data',
        tr: {
          title: 'Müşteri verisi ve KVKK',
          body: 'Formda hangi onayın alındığı, verinin ne kadar saklandığı ve silme isteği gelince ne yapacağınız.',
          words: 'kişisel veri gizlilik onay silme',
        },
        en: {
          title: 'Customer data and privacy law',
          body: 'Which consent the form collects, how long data is kept and what to do with a deletion request.',
          words: 'personal data privacy consent delete gdpr kvkk',
        },
      },
    ],
  },
];
