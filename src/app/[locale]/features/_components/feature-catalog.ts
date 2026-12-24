import type { SiteImageName } from '@/components/marketing/ritim/media';

/**
 * Every product surface the /features hub lists, with copy that is true for
 * the product today (checked against the code, spec §2/§3). The hub renders
 * the full catalog; each feature page picks three entries for its "related
 * features" block, so a surface is described the same way everywhere.
 *
 * Paths are relative to /{locale}. Platform links live on /integrations and
 * the two free tools under /solutions (no /features page of their own). Panel
 * QR codes (/features/qr-codes) are the tracked codes made in the panel, not
 * the static generator.
 */

export type FeatureId =
  | 'review-management'
  | 'qr-codes'
  | 'google-reviews'
  | 'pulse-ai'
  | 'analytics-reports'
  | 'menu'
  | 'surveys'
  | 'loyalty'
  | 'attendance'
  | 'audit-center'
  | 'multi-location'
  | 'platform-links'
  | 'qr-generator'
  | 'google-profile-check';

type Localized = { tr: string; en: string };

export interface FeatureCatalogEntry {
  id: FeatureId;
  /** Path after /{locale}. */
  path: string;
  photo: SiteImageName;
  group: 'feedback' | 'operations' | 'free';
  name: Localized;
  /** Two or three sentences for the hub card. */
  summary: Localized;
  /** One sentence for "related features" cards. */
  short: Localized;
  linkLabel: Localized;
}

export const FEATURE_CATALOG: readonly FeatureCatalogEntry[] = [
  {
    id: 'review-management',
    path: '/features/review-management',
    photo: 'yorum-telefon',
    group: 'feedback',
    name: { tr: 'Yorum yönetimi', en: 'Review management' },
    summary: {
      tr: 'Müşterilerinizin QR kodla bıraktığı puan ve yorumlar tek gelen kutusunda toplanır. 1–3 yıldızlık geri bildirimde anında e-posta ve isterseniz telefon bildirimi alırsınız; müşteri e-posta adresini bıraktıysa yanıtınız ona e-postayla gider. Google işletme profilinizin puanını, yorum sayısını ve Google’ın paylaştığı en fazla 5 yorumu da panelde görürsünüz.',
      en: 'The ratings and comments your customers leave through your QR codes land in one inbox. You get an instant e-mail, and a phone notification if you turn it on, for 1–3★ feedback and, when the customer left an address, you reply by e-mail. Your Google Business Profile rating, review count and up to 5 reviews Google shares also appear in the panel.',
    },
    short: {
      tr: 'QR kodla gelen puan ve yorumlar tek gelen kutusunda; düşük puanda e-posta ve telefon bildirimi.',
      en: 'Ratings and comments from your QR codes in one inbox, with an e-mail and a phone notification for low ratings.',
    },
    linkLabel: { tr: 'Yorum yönetimini inceleyin', en: 'Explore review management' },
  },
  {
    id: 'qr-codes',
    path: '/features/qr-codes',
    photo: 'qr-seti',
    group: 'feedback',
    name: { tr: 'QR kodları', en: 'QR codes' },
    summary: {
      tr: 'Panelde üç adımda geri bildirim QR kodu oluşturun: işletme ve masa etiketi, renk ve müşterinin gideceği yorum sayfası. Kodu PNG ya da A5 PDF olarak alın veya masa üçgeni, masa kartı, çıkartma ve adisyon kartı olarak yazdırın; isterseniz yanına menü ve Wi-Fi QR’ı eklenir. Hangi QR’ın okutulup puan getirdiğini QR sayfasındaki rapor gösterir.',
      en: 'Create a feedback QR code in the panel in three steps: business and table label, colours and the review page the customer goes to. Get it as PNG or an A5 PDF, or print it as a table tent, table cards, stickers or check presenter cards, with an optional menu and Wi-Fi QR. A report on the QR page shows which code gets scanned and brings ratings.',
    },
    short: {
      tr: 'Masaya ve platforma özel QR kod; masa kartı ve çıkartma baskısı, QR noktası raporu.',
      en: 'QR codes per table and per platform, with table cards, stickers and a per-code report.',
    },
    linkLabel: { tr: 'QR kodlarını inceleyin', en: 'Explore QR codes' },
  },
  {
    id: 'google-reviews',
    path: '/features/google-reviews',
    photo: 'google-profil',
    group: 'feedback',
    name: { tr: 'Google yorumları', en: 'Google reviews' },
    summary: {
      tr: 'İşletmenizi adıyla arayıp seçin; panelin Google İşletme Profili sayfasında Google puanınız, yorum sayınız, Google’ın paylaştığı en fazla 5 yorum ve profil kontrol listesi görünür. Google işletme sağlığı bunları tek bir skorda toplar; “AI ile analiz et” (Premium) kısa bir yapılacaklar listesi hazırlar. Bir Google puan hedefi seçip kaç yeni yorum kaldığını görürsünüz. Yakındaki aynı türden işletmelerin Google puanını ve yorum sayısını tek düğmeyle sizinkiyle karşılaştırırsınız. Google yorum bağlantınız otomatik oluşur ve QR akışınıza eklenir.',
      en: 'Search for your business by name and pick it; the panel’s Google Business Profile page shows your Google rating, review count, up to 5 reviews Google shares and a profile checklist. Google profile health brings them into one score, and “Analyse with AI” (Premium) prepares a short to-do list. Pick a Google rating goal and see how many new reviews are left. One button compares your Google rating and review count with nearby businesses of the same kind. Your Google review link is created automatically and added to your QR flow.',
    },
    short: {
      tr: 'Google puanı, puan hedefi, işletme sağlığı skoru ve yakındaki işletmelerle karşılaştırma.',
      en: 'Google rating, a rating goal, a profile health score and a comparison with nearby businesses.',
    },
    linkLabel: { tr: 'Google yorumlarını inceleyin', en: 'Explore Google reviews' },
  },
  {
    id: 'pulse-ai',
    path: '/features/pulse-ai',
    photo: 'pulse-ai-taslak',
    group: 'feedback',
    name: { tr: 'Pulse AI', en: 'Pulse AI' },
    summary: {
      tr: 'Düşük puanlı geri bildirime sıcak, resmi ya da özür dileyen tonda 2–4 cümlelik bir yanıt taslağı hazırlar. Taslaklar Türkçe ya da İngilizcedir; taslağı siz düzenler, onaylar ve gönderirsiniz.',
      en: 'Drafts a 2–4 sentence reply to low-rated feedback in a warm, formal or apologetic tone. Drafts are in Turkish or English; you edit them, approve them and send them yourself.',
    },
    short: {
      tr: 'Düşük puanlı geri bildirime seçtiğiniz tonda yanıt taslağı; onayınız olmadan gönderilmez.',
      en: 'Reply drafts for low-rated feedback in the tone you choose; nothing goes out without your approval.',
    },
    linkLabel: { tr: 'Pulse AI’ı inceleyin', en: 'Explore Pulse AI' },
  },
  {
    id: 'analytics-reports',
    path: '/features/analytics-reports',
    photo: 'analitik-bloklar',
    group: 'feedback',
    name: { tr: 'Analitik ve raporlar', en: 'Analytics and reports' },
    summary: {
      tr: 'Son 7, 30 ya da 90 gün, son 12 ay veya seçtiğiniz bir aralık için yorum sayısını, ortalama puanı, yanıt süresini ve memnun ile memnun olmayan müşteri oranını izleyin. Geri bildirimlerin hangi gün ve saatlerde yoğunlaştığını görün, raporu CSV olarak indirin; geri bildirim gelen haftalarda pazartesi günü özet e-postası gelir.',
      en: 'Track review count, average rating, reply time and the share of happy versus unhappy customers for the last 7, 30 or 90 days, the last 12 months or a range you pick. See the days and hours when feedback peaks, export the report as CSV and get a summary e-mail on Mondays in weeks with feedback.',
    },
    short: {
      tr: 'Yorum sayısı, ortalama puan, yanıt süresi ve memnuniyet farkı; CSV rapor ve haftalık özet.',
      en: 'Review count, average rating, reply time and happy vs unhappy, with CSV export and a weekly summary.',
    },
    linkLabel: { tr: 'Analitiği inceleyin', en: 'Explore analytics' },
  },
  {
    id: 'platform-links',
    path: '/integrations',
    photo: 'cok-platform',
    group: 'feedback',
    name: { tr: 'Platform bağlantıları', en: 'Platform links' },
    summary: {
      tr: 'Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp ve Foursquare yorum sayfalarının bağlantısını tek yerden yönetin; bağlantılar her gün otomatik kontrol edilir. Buaze bu platformlardan yorum çekmez, müşterinin yorum yazacağı sayfanın bağlantısını tutar.',
      en: 'Manage the review-page links for Google, Yemeksepeti, Getir, Uber Eats Trendyol Go, Tripadvisor, Booking.com, Airbnb, Yandex, Yelp and Foursquare in one place; the links are checked automatically every day. Buaze does not import reviews from these platforms; it keeps the link to the page where the customer writes the review.',
    },
    short: {
      tr: '10 yorum platformunun bağlantısı tek yerde; her gün otomatik kontrol.',
      en: 'Links to 10 review platforms in one place, checked automatically every day.',
    },
    linkLabel: { tr: 'Platform bağlantılarını inceleyin', en: 'Explore platform links' },
  },
  {
    id: 'menu',
    path: '/features/menu',
    photo: 'qr-menu',
    group: 'operations',
    name: { tr: 'QR Menü', en: 'QR Menu' },
    summary: {
      tr: 'Elinizdeki menünün fotoğrafını ya da PDF’ini yükleyin; ürünler ve fiyatlar okunur, siz kontrol edip onaylarsınız. Sürükle-bırak düzenleyici, hazır menü tasarımı, ürün görselleri, 12 rozet ve 12 alerjen etiketi. Menüye özel QR kodu PNG ya da SVG olarak indirir, hangi ürünün ilgi gördüğünü menü analitiğinde izlersiniz.',
      en: 'Upload a photo or PDF of the menu you already have; the items and prices are read and you check them before anything is added. Drag-and-drop editor, a ready-made menu design, product photos, 12 badges and 12 allergen labels. Download a dedicated menu QR code as PNG or SVG and see which items get attention in menu analytics.',
    },
    short: {
      tr: 'Fotoğraftan kurulan, hazır tasarımlı dijital menü; menüye özel QR kod ve menü analitiği.',
      en: 'A digital menu set up from a photo, with a ready-made design, its own QR code and menu analytics.',
    },
    linkLabel: { tr: 'QR Menü’yü inceleyin', en: 'Explore QR Menu' },
  },
  {
    id: 'surveys',
    path: '/features/surveys',
    photo: 'anket-telefon',
    group: 'operations',
    name: { tr: 'Anketler', en: 'Surveys' },
    summary: {
      tr: 'Yıldız, 0–10 tavsiye (NPS), metin ve çoktan seçmeli sorularla kısa anketler hazırlayın; isterseniz 8 hazır şablondan birinden başlayın. Anketi QR kod ya da bağlantıyla paylaşır, yanıtları panelde okur ve CSV olarak indirirsiniz.',
      en: 'Create short surveys with star, 0–10 recommend (NPS), text and multiple-choice questions, starting from one of 8 templates if you like. Share them by QR code or link, read the answers in the panel and export them as CSV.',
    },
    short: {
      tr: 'QR kodla açılan kısa anketler; 0–10 tavsiye sorusu ve 8 hazır şablon.',
      en: 'Short surveys that open with a QR code, with a 0–10 recommend question and 8 templates.',
    },
    linkLabel: { tr: 'Anketleri inceleyin', en: 'Explore surveys' },
  },
  {
    id: 'loyalty',
    path: '/features/loyalty',
    photo: 'sadakat-karti',
    group: 'operations',
    name: { tr: 'Sadakat kartı', en: 'Loyalty card' },
    summary: {
      tr: 'Kafe, restoran, berber ve salonlar için dijital damga ya da puan kartı. Müşteri kasadaki QR ya da NFC etiketiyle kartını telefonunda açar; siz kartını telefonunuzun kamerasıyla okutup ziyaret ekler, ödülü verirsiniz. Şubelerde tek kart, ödül bildirimi, geri çağırma maili, seviyeler ve 6 hazır şablon vardır.',
      en: 'A digital stamp or points card for cafés, restaurants, barbers and salons. Customers open it on their phone with the QR or an NFC tag at the counter; you scan their card with your phone’s camera to add visits and give rewards. One card for all branches, reward alerts, a win-back e-mail, tiers and 6 ready templates.',
    },
    short: {
      tr: 'Uygulamasız dijital damga ya da puan kartı; telefonla okutup ödülü verirsiniz, şubelerde tek kart.',
      en: 'An app-free digital stamp or points card you scan with a phone; one card for all branches.',
    },
    linkLabel: { tr: 'Sadakat kartını inceleyin', en: 'Explore the loyalty card' },
  },
  {
    id: 'attendance',
    path: '/features/attendance',
    photo: 'mesai-telefon',
    group: 'operations',
    name: { tr: 'Mesai takibi', en: 'Staff hours' },
    summary: {
      tr: 'Personel kapıdaki QR kodu kendi telefonuyla okutup giriş ve çıkış yapar. Yazdırdığınız kod sabittir; telefonun yeri, düğmeye dokunulunca bir kez kapının yeriyle karşılaştırılır ve saklanmaz. Değişen vardiyaları haftalık planda yazar, kimin içeride olduğunu, geç kalanları, çalışma sürelerini ve fazla mesaiyi panelde görür, her pazartesi özetini e-postayla alırsınız. Çalışan da davetle açtığı kendi panelinde vardiyasını ve saatlerini görür, izin ister. Her pakette vardır, personel başına ücret alınmaz.',
      en: 'Staff scan the QR code at the door with their own phone to check in and out. The printed code stays the same; when they tap the button, the phone’s position is compared with the door once and not stored. You plan changing shifts week by week and see who is in, who was late, the hours worked and the overtime in the panel, with a summary by e-mail every Monday. Employees open their own panel with an invite to see their shifts and hours and to ask for leave. It is in every plan, with no fee per person.',
    },
    short: {
      tr: 'Kapıdaki QR kodla personel giriş çıkışı, vardiya planı ve çalışanın kendi paneli.',
      en: 'Staff check in and out with the QR code at the door; a shift plan and a panel of their own.',
    },
    linkLabel: { tr: 'Mesai takibini inceleyin', en: 'Explore staff hours' },
  },
  {
    id: 'audit-center',
    path: '/features/audit-center',
    photo: 'denetim-listesi',
    group: 'operations',
    name: { tr: 'Denetim Merkezi', en: 'Audit Center' },
    summary: {
      tr: 'Hijyen, açılış ve vardiya devri kontrol listelerini ya da işe alım testlerini hazır şablonlardan (şu an Türkçe) veya sıfırdan oluşturun. Ekibiniz giriş yapmadan telefondan doldurur; puanı ve en sık sorun çıkan maddeleri siz görürsünüz.',
      en: 'Set up hygiene, opening and shift-handover checklists and hiring tests from scratch or from ready templates (currently in Turkish). Your team fills them in on a phone without logging in, and you see the score and the items that fail most often.',
    },
    short: {
      tr: 'Kontrol listeleri ve testler; ekibiniz telefondan doldurur, puanı siz görürsünüz.',
      en: 'Checklists and tests your team fills in on a phone, scored for you.',
    },
    linkLabel: { tr: 'Denetim Merkezi’ni inceleyin', en: 'Explore the Audit Center' },
  },
  {
    id: 'multi-location',
    path: '/features/multi-location',
    photo: 'subeler-maket',
    group: 'operations',
    name: { tr: 'Çok şubeli işletmeler', en: 'Multi-location' },
    summary: {
      tr: 'Tüm şubelerinizi tek hesapta yönetin: işletme seçiciyle geçin, işletmeler tablosunda ilgi bekleyen şubeyi görün, 7, 30 ya da 90 günlük şube raporunu PDF olarak paylaşın. Ekibinize yalnızca kendi şubelerini açın.',
      en: 'Run all your locations in one account: switch with the business switcher, spot the location that needs attention in the businesses table and share the 7, 30 or 90-day branch report as a PDF. Give your team access to their own locations only.',
    },
    short: {
      tr: 'Şubeler tek hesapta; işletmeler tablosu, PDF şube raporu ve şubeye göre ekip yetkisi.',
      en: 'All locations in one account, with a businesses table, a PDF branch report and per-location team access.',
    },
    linkLabel: { tr: 'Çok şubeli kullanımı inceleyin', en: 'Explore multi-location' },
  },
  {
    id: 'qr-generator',
    path: '/solutions/qr-generator',
    photo: 'adisyon-kabi',
    group: 'free',
    name: { tr: 'Ücretsiz QR kod oluşturucu', en: 'Free QR code generator' },
    summary: {
      tr: 'Hesap açmadan statik bir QR kod oluşturun, 4 kart temasından birini seçip PNG olarak indirin ya da A5 boyutunda PDF olarak yazdırın. Statik kodun taramaları takip edilmez; geri bildirim toplamak için QR kodunuzu panelde oluşturursunuz.',
      en: 'Make a static QR code without an account, pick one of 4 card themes and download it as PNG or print it as an A5 PDF. Scans of a static code are not tracked; to collect feedback, you create your QR code in the panel.',
    },
    short: {
      tr: 'Hesap açmadan statik QR kod; 4 kart teması, PNG indirme ve PDF yazdırma.',
      en: 'A static QR code without an account; 4 card themes, PNG download and PDF printing.',
    },
    linkLabel: { tr: 'QR kod oluşturun', en: 'Create a QR code' },
  },
  {
    id: 'google-profile-check',
    path: '/solutions/google-profile-check',
    photo: 'yorum-linki',
    group: 'free',
    name: { tr: 'Ücretsiz Google profil analizi', en: 'Free Google profile check' },
    summary: {
      tr: 'İşletmenizin adını yazın; Google puanınızı, yorum sayınızı ve telefon, saat, fotoğraf gibi altı temel bilgiden hangisinin eksik olduğunu görün. Google yorum bağlantınız da raporun altında hazır durur.',
      en: 'Type the name of your business to see your Google rating, your review count and which of six basics, such as phone, hours and photos, are missing. Your Google review link is ready below the report.',
    },
    short: {
      tr: 'Hesap açmadan Google puanı, yorum sayısı ve altı maddelik profil kontrolü.',
      en: 'Your Google rating, review count and a six-point profile check, without an account.',
    },
    linkLabel: { tr: 'Profilinizi analiz edin', en: 'Check your profile' },
  },
];

export function getFeature(id: FeatureId): FeatureCatalogEntry {
  const entry = FEATURE_CATALOG.find((f) => f.id === id);
  if (!entry) throw new Error(`Unknown feature id: ${id}`);
  return entry;
}

/** "Related features" cards for a page: name + one sentence + link. */
export function relatedFeatureLinks(ids: readonly FeatureId[], locale: 'tr' | 'en') {
  return ids.map((id) => {
    const entry = getFeature(id);
    return {
      href: `/${locale}${entry.path}`,
      title: entry.name[locale],
      body: entry.short[locale],
      photo: entry.photo,
    };
  });
}
