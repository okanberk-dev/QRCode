/**
 * Marketing image registry (CLAUDE.md §62; sources, licences and the render
 * pipeline: docs/design/MARKETING_IMAGES.md).
 *
 * The set shows the product itself: the card the panel's print kit prints
 * and real Buaze screens with sample data ("Örnek Kafe"), rendered in one
 * light. Every entry carries its size and a real alt text, so the pages, the
 * image sitemap and the JSON-LD (`primaryImageOfPage`) say the same thing.
 * `en: true` = the picture contains readable text and has an English version
 * under public/images/site/en/.
 *
 * Replace a picture by saving a new file under the same name; do not use
 * another company's photos or logos.
 */
type Entry = { w: number; h: number; en?: boolean; alt: { tr: string; en: string } };

export const SITE_IMAGES = {
  'masa-karti-kafe': {
    w: 2400,
    h: 1500,
    en: true,
    alt: {
      tr: 'Akşam restoranında ahşap masanın üzerinde QR kodlu puan kartı ve yanında yıldız verme ekranı açık bir telefon',
      en: 'A QR rating card on a wooden restaurant table in the evening, next to a phone showing the star rating screen',
    },
  },
  'masa-karti-kafe-dikey': {
    w: 1200,
    h: 1800,
    en: true,
    alt: {
      tr: 'Restoran masasında QR kodlu puan kartı ve yıldız verme ekranı açık telefon',
      en: 'A QR rating card and a phone with the star rating screen on a restaurant table',
    },
  },
  kapanis: {
    w: 2400,
    h: 1200,
    en: true,
    alt: {
      tr: 'Boşalmış restoranda masanın üzerinde duran siyah QR puan kartı',
      en: 'A black QR rating card on a table in an empty restaurant',
    },
  },
  'qr-seti': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Buaze baskı kitinden çıkan QR kodlu masa üçgeni, masa kartı, çıkartmalar ve adisyon kartı',
      en: 'A QR table tent, table card, stickers and check card printed with the Buaze print kit',
    },
  },
  'yorum-telefon': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kahve fincanı ve kalemin yanında, Buaze geri bildirim kutusu açık bir telefon',
      en: 'A phone showing the Buaze feedback inbox next to a coffee cup and a pen',
    },
  },
  'bildirim-telefon': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kilit ekranında iki yıldızlık geri bildirim bildirimi görünen telefon',
      en: 'A phone lock screen with a notification for a two-star rating',
    },
  },
  'google-profil': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Beyaz sokak maketinde limon yeşili konum iğnesiyle işaretlenmiş siyah dükkân',
      en: 'A white scale model of a street with one black shop marked by a lime location pin',
    },
  },
  'google-profil-2': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Sokak maketinde önden görünen siyah dükkân ve üzerindeki konum iğnesi',
      en: 'The black shop of the street model seen from the front, with a location pin above it',
    },
  },
  'pulse-ai-taslak': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Güneş alan masada, üzerinde kalem ve not kâğıdı duran basılı yanıt taslağı',
      en: 'A printed reply draft on a sunlit desk with a pen and a note on top',
    },
  },
  'analitik-bloklar': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Siyah ve limon yeşili bloklardan yapılmış, yükselen çizgili sütun grafik',
      en: 'A bar chart built from black and lime blocks with a rising line',
    },
  },
  'qr-menu': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kruvasan ve sütlü kahvenin arasında, dijital QR menü açık bir telefon',
      en: 'A phone showing a digital QR menu between a croissant and a flat white',
    },
  },
  'sadakat-karti': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kafe tezgâhında damgaları dolan dijital sadakat kartı açık bir telefon, QR kart ve NFC etiketi',
      en: 'A phone with a digital stamp card on a café counter, next to a QR card and an NFC tag',
    },
  },
  'anket-telefon': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Saksı çiçeği ve kahvenin arasında, kısa müşteri anketi açık bir telefon',
      en: 'A phone showing a short customer survey between a plant and a coffee',
    },
  },
  'denetim-listesi': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Paslanmaz tezgâhta, maddeleri işaretlenmiş günlük açılış kontrol listesi',
      en: 'A daily opening checklist with ticked items on a steel counter',
    },
  },
  'mesai-kapi': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kafenin personel kapısının yanında, duvarda asılı “Girerken ve çıkarken okutun” yazan QR kodlu afiş',
      en: 'A “Scan on your way in and out” QR poster on the wall beside the staff door of a café',
    },
  },
  'mesai-telefon': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Personelin haftalık giriş çıkış saatlerini gösteren mesai sayfası açık bir telefon',
      en: 'A phone showing a staff member’s time card with the arrival and leaving times of the week',
    },
  },
  'subeler-maket': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Limon yeşili tenteli üç şube maketi ve önlerinden geçen nabız çizgisi',
      en: 'Scale models of three branches with lime awnings and a pulse line running past them',
    },
  },
  'sektor-restoran': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Restoran masasında tabak, su bardağı ve limonların yanında QR kodlu puan kartı',
      en: 'A QR rating card on a restaurant table next to a plate, a glass of water and lemons',
    },
  },
  'sektor-otel': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Otel odasında, oda kartı ve vazonun yanında “Konaklamanızı puanlayın” yazan QR kart',
      en: 'A “Rate your stay” QR card in a hotel room next to a key card and a vase',
    },
  },
  'sektor-klinik': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Klinik danışma bankosunda saksı ve gözlüğün yanında beyaz QR puan kartı',
      en: 'A white QR rating card on a clinic front desk next to a plant and glasses',
    },
  },
  'sektor-kuafor': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Kuaför tezgâhında bakım şişelerinin yanında siyah QR puan kartı, arkada berber koltuğu',
      en: 'A black QR rating card on a salon counter next to care bottles, a barber chair behind it',
    },
  },
  'sektor-magaza': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Mağaza kasasında ödeme cihazı ve alışveriş çantasının yanında QR puan kartı',
      en: 'A QR rating card at a shop checkout next to a card reader and a shopping bag',
    },
  },
  'sektor-paket': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Üzerinde “Siparişinizi puanlayın” QR çıkartması olan paket servis çantası',
      en: 'A takeaway bag with a “Rate your order” QR sticker',
    },
  },
  'esit-baglanti': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Bir yıldızdan beş yıldıza beş kart; hepsinde aynı “Herkese açık yorum yaz” düğmesi var',
      en: 'Five cards from one star to five, all with the same “Write a public review” button',
    },
  },
  'dort-yontem': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Ahşap masada kâğıt anket formu, basılı tablo, QR çıkartması ve Buaze paneli açık telefon',
      en: 'A paper feedback form, a printed spreadsheet, a QR sticker and a phone with the Buaze panel on a desk',
    },
  },
  'adisyon-kabi': {
    w: 1600,
    h: 1200,
    en: true,
    alt: {
      tr: 'Adisyon kabında fişin üzerinde duran QR kodlu “Yemeğiniz nasıldı?” kartı',
      en: 'A “How was your meal?” QR card on top of the receipt in a check presenter',
    },
  },
  hakkimizda: {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Limon yeşili zeminde üç boyutlu Buaze logosu: içinde nabız çizgisi olan yorum balonu',
      en: 'The Buaze logo in three dimensions on lime: a speech bubble with a pulse line inside',
    },
  },
  'olumsuz-yorum': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'İki yıldızlı siyah ve beş yıldızlı limon yeşili iki yorum balonu',
      en: 'Two review bubbles: a black one with two stars and a lime one with five',
    },
  },
  'yorum-linki': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Ortasında tek bir limon yeşili halka olan siyah zincir',
      en: 'A black chain with a single lime link in the middle',
    },
  },
  'cok-platform': {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'On küçük kutuya ince kablolarla bağlanan limon yeşili Buaze kutusu',
      en: 'A lime Buaze tile connected to ten small tiles by thin cables',
    },
  },
  'bos-stand': {
    w: 1600,
    h: 1200,
    alt: { tr: 'Masada içinde kart olmayan ahşap kart standı', en: 'An empty wooden card stand on a table' },
  },
  zarf: {
    w: 1600,
    h: 1200,
    alt: { tr: 'Limon yeşili mühürlü siyah zarf', en: 'A black envelope with a lime seal' },
  },
  zaman: {
    w: 1600,
    h: 1200,
    alt: {
      tr: 'Bir dilimi limon yeşiliyle işaretlenmiş siyah masa saati ve yanında üç blok',
      en: 'A black desk clock with one slice marked in lime, next to three blocks',
    },
  },
} as const satisfies Record<string, Entry>;

export type SiteImageName = keyof typeof SITE_IMAGES;

export function siteImage(name: SiteImageName, locale: 'tr' | 'en') {
  const entry: Entry = SITE_IMAGES[name];
  return {
    src: `/images/site/${locale === 'en' && entry.en ? 'en/' : ''}${name}.jpg`,
    width: entry.w,
    height: entry.h,
    alt: entry.alt[locale],
  };
}

/** Sector page slug → its picture (home tiles, /solutions, feature pages). */
export const SECTOR_IMAGE: Record<string, SiteImageName> = {
  restaurants: 'sektor-restoran',
  delivery: 'sektor-paket',
  hotels: 'sektor-otel',
  healthcare: 'sektor-klinik',
  'beauty-salon': 'sektor-kuafor',
  retail: 'sektor-magaza',
};

/** Registry entry behind a stored path ('/images/site/en/qr-menu.jpg'), or null. */
export function siteImageBySrc(src: string, locale: 'tr' | 'en') {
  const name = /^\/images\/site\/(?:en\/)?([a-z0-9-]+)\.jpg$/.exec(src)?.[1];
  return name && name in SITE_IMAGES ? { ...siteImage(name as SiteImageName, locale), src } : null;
}

/** Feature page slug → its picture (hero, feature index, menus, related links). */
export const FEATURE_IMAGE: Record<string, SiteImageName> = {
  'qr-codes': 'qr-seti',
  'review-management': 'yorum-telefon',
  'google-reviews': 'google-profil',
  'pulse-ai': 'pulse-ai-taslak',
  'analytics-reports': 'analitik-bloklar',
  menu: 'qr-menu',
  loyalty: 'sadakat-karti',
  surveys: 'anket-telefon',
  attendance: 'mesai-kapi',
  'audit-center': 'denetim-listesi',
  'multi-location': 'subeler-maket',
  integrations: 'cok-platform',
};
