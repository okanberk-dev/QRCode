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
          body: "Google'da adıyla arayın; ad, adres ve yorum sayfanız oradan gelir.",
          words: 'şube restoran mağaza yeni ekle google',
        },
        en: {
          title: 'Add your business',
          body: 'Search for it by name on Google; the name, address and review page come from there.',
          words: 'branch branches location new add google',
        },
      },
      {
        id: 'platforms',
        path: '/platforms',
        article: 'redirect-threshold',
        tr: {
          title: 'Yorum sayfalarını bağlayın',
          body: 'Google, Yemeksepeti, Tripadvisor. Yüksek puanda hangisinin açılacağını da seçersiniz.',
          words: 'hesap platform link bağlantı getir trendyol booking airbnb yönlendirme eşik yıldız',
        },
        en: {
          title: 'Connect your review pages',
          body: 'Google, Yemeksepeti, Tripadvisor. You also choose which one opens after a high rating.',
          words: 'link getir trendyol booking airbnb redirect threshold stars',
        },
      },
      {
        id: 'qr',
        path: '/qr?new=1',
        article: 'qr-placement-guide',
        tr: {
          title: 'QR kodunu oluşturup yerine koyun',
          body: 'Masa kartı, çıkartma ya da adisyon kabı kartı olarak yazdırın.',
          words: 'karekod etiket masa yazdır baskı kart çıkartma pdf indir',
        },
        en: {
          title: 'Create the QR code and put it in place',
          body: 'Print it as a table card, a sticker or a bill-holder card.',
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
          body: "E-posta bırakan müşteriye yazarsınız; isterseniz taslağı Pulse AI hazırlar.",
          words: 'yorum şikayet cevap yanıtla yapay zeka şablon',
        },
        en: {
          title: 'Reply to a low rating',
          body: 'Write to customers who left an e-mail; Pulse AI can draft the reply for you.',
          words: 'review complaint answer ai template',
        },
      },
      {
        id: 'alerts',
        path: '/account?section=notifications',
        article: 'phone-notifications',
        tr: {
          title: 'Yeni yorumdan haberdar olmak',
          body: '1-3 yıldızda e-posta gelir, telefon bildirimi de açabilirsiniz.',
          words: 'bildirim e-posta mail uyarı telefon rapor haftalık özet',
        },
        en: {
          title: 'Hear about new reviews',
          body: 'You get an e-mail for 1-3 stars and can turn on phone notifications.',
          words: 'notification email alert phone report weekly summary',
        },
      },
      {
        id: 'google',
        path: '/google-profile',
        article: 'nearby-business-comparison',
        tr: {
          title: "Google'daki durumunuza bakmak",
          body: 'Puanınız, son yorumlar, profilde eksik kalanlar ve yakındaki işletmeler.',
          words: 'google işletme profili puan harita rakip',
        },
        en: {
          title: 'Check how you look on Google',
          body: 'Your rating, latest reviews, what your profile lacks and nearby businesses.',
          words: 'google business profile rating maps competitor',
        },
      },
      {
        id: 'attendance',
        path: '/attendance',
        article: 'staff-hours-setup',
        tr: {
          title: 'Personelin giriş çıkışını görmek',
          body: 'Personel kapıdaki kodu okutur; kim içeride, kim gecikti görürsünüz.',
          words: 'mesai haftalık toplam vardiya planı fazla mesai puantaj geç kalma personel çalışma saati nfc',
        },
        en: {
          title: 'See when staff come and go',
          body: 'Staff scan the code at the door; you see who is inside and who is late.',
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
          body: 'Her QR noktasının kaç kez okutulduğu ve kaç puan getirdiği.',
          words: 'etiket masa okutma rapor performans tarama',
        },
        en: {
          title: 'Which QR brings ratings?',
          body: 'How often every QR was scanned and how many ratings it brought.',
          words: 'table scan report performance',
        },
      },
      {
        id: 'analytics',
        path: '/analytics',
        article: 'weekly-review-ritual',
        tr: {
          title: 'Yoğun saatler, puan değişimi, konular',
          body: 'Seçtiğiniz dönemi öncekiyle karşılaştırın, raporu indirin.',
          words: 'analitik paylaş analiz grafik istatistik trend dönem',
        },
        en: {
          title: 'Busy hours, rating changes, topics',
          body: 'Compare the period you pick with the one before and download the report.',
          words: 'analytics share chart statistics trend period',
        },
      },
      {
        id: 'branches',
        path: '/restaurants',
        article: 'multi-location-management',
        tr: {
          title: 'Şubeleri karşılaştırmak',
          body: 'Her şubenin son 30 günü yan yana; rapor yazdırmaya hazır.',
          words: 'işletmeler franchise zincir çok şubeli rapor tablo',
        },
        en: {
          title: 'Compare your branches',
          body: 'The last 30 days of every branch side by side; the report is ready to print.',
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
          body: 'Müşteri kartını QR ile alır, siz kasada damga ya da puan eklersiniz.',
          words: 'uygulama damga puan ödül nfc kart üye',
        },
        en: {
          title: 'Open a loyalty card',
          body: 'Customers get the card by QR; you add stamps or points at the counter.',
          words: 'app stamp points reward nfc card member',
        },
      },
      {
        id: 'menu',
        path: '/menu',
        article: 'menu-from-photo',
        tr: {
          title: 'Dijital menü hazırlamak',
          body: 'Basılı menünün fotoğrafını yükleyin, listeyi kontrol edip yayınlayın.',
          words: 'qr menü ürün fiyat fotoğraf kategori',
        },
        en: {
          title: 'Prepare a digital menu',
          body: 'Upload a photo of the printed menu, check the list and publish it.',
          words: 'qr menu item price photo category',
        },
      },
      {
        id: 'surveys',
        path: '/surveys',
        article: 'customer-survey-setup',
        tr: {
          title: 'Kısa anket göndermek',
          body: 'Hazır şablondan başlayın, linki ya da QR kodunu paylaşın.',
          words: 'soru form memnuniyet tavsiye',
        },
        en: {
          title: 'Send a short survey',
          body: 'Start from a template and share the link or QR code.',
          words: 'question form satisfaction recommend',
        },
      },
      {
        id: 'audits',
        path: '/audits',
        article: 'audit-center',
        tr: {
          title: 'Şube denetimi yapmak',
          body: 'Kontrol listesinin linkini şubeye gönderin; sonuç puanıyla döner.',
          words: 'denetim merkezi kontrol listesi hijyen test eğitim checklist',
        },
        en: {
          title: 'Audit a branch',
          body: 'Send the checklist link to the branch; the result comes back with a score.',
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
          body: 'Yönetici, personel ya da görüntüleyen; göreceği şubeleri siz seçersiniz.',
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
          title: 'Paket seçmek ya da değiştirmek',
          body: 'Hangi modülün hangi pakette olduğuna ve toplam fiyata bakın.',
          words: 'aç modül ücret fiyat ödeme deneme abonelik',
        },
        en: {
          title: 'Choose or change your plan',
          body: 'See which plan has which module and what it costs.',
          words: 'module price payment trial subscription',
        },
      },
      {
        id: 'billing',
        path: '/account?section=billing',
        article: 'invoices-cancelation',
        tr: {
          title: 'Fatura ve ödeme bilgileri',
          body: 'Geçmiş ödemeler, faturalar ve dönem bitiş tarihi.',
          words: 'çekim otomatik fatura iptal kart yenileme uzat',
        },
        en: {
          title: 'Invoices and payments',
          body: 'Past payments, invoices and the end date of your period.',
          words: 'charge automatic invoice cancel card renew extend',
        },
      },
      {
        id: 'privacy',
        path: null,
        article: 'kvkk-consent-data',
        tr: {
          title: 'Müşteri verisi ve KVKK',
          body: 'Hangi onay alınır, veri ne kadar saklanır, silme isteğinde ne yapılır.',
          words: 'kişisel veri gizlilik onay silme',
        },
        en: {
          title: 'Customer data and privacy law',
          body: 'Which consent is collected, how long data is kept, how to delete it.',
          words: 'personal data privacy consent delete gdpr kvkk',
        },
      },
    ],
  },
];
