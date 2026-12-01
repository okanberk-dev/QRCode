import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ClipboardList, Link2, MapPin, MessageSquareReply, QrCode, Star } from 'lucide-react';
import FeaturePageLayout, { type FeaturePageCopy, type FeatureSchemaInfo } from '@/components/marketing/FeaturePageLayout';
import { buildFeatureMetadata, isFeatureLocale, type FeatureLocale } from '@/lib/seo/feature-schema';
import { relatedFeatureLinks } from '../_components/feature-catalog';
import { GoogleProfileMock } from '../_components/mocks';

// /features/google-reviews — the Google Reviews page in the panel. Facts
// from src/lib/google-places.ts (search by name, rating, review count, up to
// 5 reviews Google shares, the 6-item checklist: phone, website, hours,
// photos, business status, category; "Google Maps" attribution; content is
// shown live and never stored, only the Place ID is saved) and
// places/select (review link = writereview?placeid=…). Replying from the
// panel needs a Business Profile connection and Google's access approval
// (CLAUDE.md §53, §54): mentioned once, as not generally available.

const SLUG = 'google-reviews';

const META = {
  tr: {
    title: 'Google yorumları: profil analizi ve yorum bağlantısı',
    description:
      'İşletmenizi adıyla arayın; Google puanınızı, yorum sayınızı ve 6 maddelik profil kontrol listesini görün. Google yorum bağlantınız ve QR kodunuz hazır olur.',
  },
  en: {
    title: 'Google reviews: profile check and Google review link',
    description:
      'Search for your business by name to see your Google rating, review count and a 6-item profile checklist. Your Google review link and QR code are ready.',
  },
} as const;

const SCHEMA: Record<FeatureLocale, FeatureSchemaInfo> = {
  tr: {
    name: 'Google yorumları',
    serviceType: 'Google işletme profili analizi ve Google yorum bağlantısı',
    howToName: 'Google yorum bağlantısı ve profil kontrolü nasıl yapılır',
  },
  en: {
    name: 'Google reviews',
    serviceType: 'Google Business Profile check and Google review link',
    howToName: 'How to get your Google review link and check your profile',
  },
};

function getCopy(locale: FeatureLocale): FeaturePageCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      eyebrow: 'Google yorumları',
      title: 'Google yorumlarınız ve profiliniz tek bakışta',
      lead: 'İşletmenizi adıyla arayıp seçin; Google puanınız, yorum sayınız ve profilinizde eksik kalanlar saniyeler içinde görünür. Google yorum bağlantınız da hazır olur, QR kodunuz müşteriyi doğrudan yorum ekranına götürür.',
      secondary: { href: `${base}/google-compliance`, label: 'Google yorum kurallarını okuyun' },
      mockCaption:
        'Örnek ekran: Google profil özeti; puan, yorum sayısı ve altı maddelik kontrol listesi görünüyor.',
      definition: {
        eyebrow: 'Tanım',
        title: 'Google yorum bağlantısı nedir?',
        paragraphs: [
          'Google yorum bağlantısı, müşterinin tek dokunuşla işletmenizin Google yorum yazma ekranını açtığı adrestir. Müşteri Google Haritalar’da işletmenizi aramak zorunda kalmaz.',
          'Buaze’de bağlantıyı elle kopyalamazsınız: işletmenizi adıyla arayıp listeden seçtiğinizde bağlantı otomatik oluşur ve QR akışınıza eklenir. Aynı ekranda Google puanınızı, yorum sayınızı ve Google’ın paylaştığı en fazla 5 yorumu görürsünüz.',
          'Profil kontrol listesi telefon, web sitesi, çalışma saatleri, fotoğraflar, işletme durumu ve kategori maddelerini tek tek gösterir; eksik olanın yanında ne yapmanız gerektiği yazar.',
        ],
        note: 'Bu bilgiler Google’dan her açılışta canlı okunur ve Buaze’de saklanmaz; saklanan tek bilgi işletmenizin Google kimliğidir. Google yorumlarına panelden yanıt vermek Google İşletme Profili bağlantısı ve Google’ın erişim onayı gerektirir; bu özellik şu an genel kullanıma açık değildir.',
      },
      capabilities: {
        eyebrow: 'Neler var',
        title: 'Google yorumları sayfasında neler var',
        lead: 'Google hesabınızla giriş yapmadan çalışır.',
        items: [
          {
            icon: MapPin,
            title: 'Adla arayıp bağlayın',
            body: 'İşletmenizi adıyla arayın, sonuçlardan doğru olanı seçin. Kategori ve adres bilgisi doğru işletmeyi bulmanızı kolaylaştırır.',
          },
          {
            icon: Star,
            title: 'Puan ve yorum sayısı',
            body: 'Google’daki ortalama puanınız ve toplam yorum sayınız panelde görünür; Google’ın paylaştığı en fazla 5 yorumu da okursunuz.',
          },
          {
            icon: ClipboardList,
            title: '6 maddelik profil kontrolü',
            body: 'Telefon, web sitesi, çalışma saatleri, fotoğraflar, işletme durumu ve kategori kontrol edilir. Eksik olan maddenin yanında ne eklemeniz gerektiği yazar.',
          },
          {
            icon: Link2,
            title: 'Hazır yorum bağlantısı',
            body: 'Seçtiğiniz işletmenin Google yorum yazma bağlantısı otomatik oluşur; elle adres kopyalamanız gerekmez.',
          },
          {
            icon: QrCode,
            title: 'QR akışına bağlı',
            body: 'Eşik ve üzerindeki puanlarda müşteri bu bağlantıyla Google yorum ekranına gider. Eşiğin altında önce size yazabilir; Google bağlantısı aynı ekranda görünür.',
          },
          {
            icon: MessageSquareReply,
            title: 'Google’dan yanıt (erişim onayına bağlı)',
            body: 'Google İşletme Profili bağlantısıyla yorumları tek kutuda okuyup yanıtlamak Google’ın erişim onayına bağlıdır ve şu an genel kullanıma açık değildir.',
          },
        ],
      },
      steps: {
        eyebrow: 'Nasıl çalışır',
        title: 'Google profilinizi dört adımda bağlayın',
        items: [
          {
            title: 'Google Yorumları sayfasını açın',
            body: 'Panelde Yorumlar sayfasında Google yorumları kaynağını seçin.',
          },
          {
            title: 'İşletmenizi arayın',
            body: 'İşletme adınızı yazın, sonuçlardan kendi işletmenizi seçin.',
          },
          {
            title: 'Kontrol listesine bakın',
            body: 'Puanınızı, yorum sayınızı ve profilinizde eksik kalan maddeleri görün; eksikleri Google profilinizden tamamlayın.',
          },
          {
            title: 'QR kodunuzu basın',
            body: 'Yorum bağlantınız QR akışınıza eklenir. QR kodunuzu müşterinin kolayca göreceği yere koyun.',
          },
        ],
      },
      facts: {
        eyebrow: 'Kısaca',
        title: 'Google yorumları bir bakışta',
        items: [
          { value: '6', label: 'Profil kontrol listesi maddesi' },
          { value: '5', label: 'Google’ın paylaştığı en fazla yorum' },
          { value: 'Gerekmez', label: 'Google hesabıyla giriş' },
          { value: 'Saklanmaz', label: 'Google içeriği; yalnızca işletme kimliği tutulur' },
        ],
      },
      sectors: {
        eyebrow: 'Sektörler',
        title: 'Google yorumları kimin için önemli',
        lead: 'Müşterinin işletme ararken ilk baktığı yer çoğu sektörde Google’dır.',
        items: [
          { slug: 'restaurants', use: 'Yakındaki restoranı arayan müşteri önce puana ve son yorumlara bakar.' },
          { slug: 'hotels', use: 'Booking.com ve Tripadvisor’ın yanında Google puanı da konaklama kararını etkiler.' },
          { slug: 'healthcare', use: 'Klinik seçen hasta adres, çalışma saatleri ve yorumları Google’da görür.' },
          { slug: 'beauty-salon', use: 'Randevu öncesi müşteri fotoğraflara ve yorumlara bakar.' },
          { slug: 'retail', use: 'Mağaza saatleri ve konum Google profilinden okunur.' },
          { slug: 'delivery', use: 'Paket servis platformlarının yanında Google’daki puan da güven verir.' },
        ],
      },
      faq: {
        eyebrow: 'Sık sorulan sorular',
        title: 'Google yorumları hakkında sorular',
        items: [
          {
            q: 'Google yorum bağlantımı nasıl alırım?',
            a: 'Panelde Google Yorumları sayfasında işletmenizi adıyla arayıp seçin. Bağlantı otomatik oluşur ve QR akışınıza eklenir; Google Haritalar’dan adres kopyalamanız gerekmez.',
          },
          {
            q: 'Google hesabımla giriş yapmam gerekir mi?',
            a: 'Hayır. Puan, yorum sayısı, Google’ın paylaştığı en fazla 5 yorum ve profil kontrol listesi Google hesabıyla giriş yapmadan görünür.',
          },
          {
            q: 'Buaze Google yorumlarımı saklıyor mu?',
            a: 'Hayır. Puan, yorum metni ve yorumcu bilgisi her açılışta Google’dan canlı okunur ve saklanmaz. Buaze yalnızca seçtiğiniz işletmenin Google kimliğini ve yorum bağlantısını tutar.',
          },
          {
            q: 'Google yorumlarına Buaze üzerinden yanıt verebilir miyim?',
            a: 'Panelden yanıt vermek Google İşletme Profili bağlantısı ve Google’ın erişim onayı gerektirir; bu özellik şu an genel kullanıma açık değildir. Onay verilen işletmelerde yanıtlar Pulse AI taslağıyla hazırlanabilir, ancak her zaman siz onaylayıp gönderirsiniz.',
          },
          {
            q: 'Buaze olumsuz Google yorumlarını gizleyebilir veya silebilir mi?',
            a: 'Hayır. Buaze Google’daki yorumları silmez, gizlemez veya değiştirmez ve yorum karşılığında ödül sunmaz. Müşteri her puanda istediği yere yorum yazabilir.',
          },
          {
            q: 'Profil kontrol listesi neye bakıyor?',
            a: 'Telefon numarası, web sitesi, çalışma saatleri, fotoğraflar, işletme durumu (açık, geçici veya kalıcı kapalı) ve kategori. Eksik ya da hatalı görünen maddenin yanında ne yapmanız gerektiği yazar; değişikliği Google profilinizden yaparsınız.',
          },
        ],
        more: { href: `${base}/google-compliance`, label: 'Google yorum kuralları' },
      },
      related: {
        eyebrow: 'İlgili özellikler',
        title: 'Google yorumlarıyla birlikte çalışır',
        items: relatedFeatureLinks(['qr-codes', 'review-management', 'platform-links'], locale),
      },
      ctaTitle: 'Google profilinizi bağlayın',
    };
  }

  return {
    eyebrow: 'Google reviews',
    title: 'Your Google reviews and profile at a glance',
    lead: 'Search for your business by name and pick it; your Google rating, review count and what is missing from your profile appear in seconds. Your Google review link is ready too, so your QR code takes customers straight to the review screen.',
    secondary: { href: `${base}/google-compliance`, label: 'Read the Google review rules' },
    mockCaption: 'Sample screen: the Google profile overview, with the rating, review count and the six-item checklist.',
    definition: {
      eyebrow: 'Definition',
      title: 'What is a Google review link?',
      paragraphs: [
        'A Google review link opens your business’s Google review screen in one tap. The customer does not have to search for you on Google Maps first.',
        'In Buaze you never copy the link by hand: search for your business by name, pick it from the list, and the link is created and added to your QR flow. The same screen shows your Google rating, review count and up to 5 reviews Google shares.',
        'The profile checklist covers phone, website, opening hours, photos, business status and category, and tells you what to fix next to anything missing.',
      ],
      note: 'This information is read live from Google every time and is not stored in Buaze; the only thing stored is your business’s Google ID. Replying to Google reviews from the panel needs a Google Business Profile connection and Google’s access approval, and is not generally available yet.',
    },
    capabilities: {
      eyebrow: 'What you get',
      title: 'What the Google reviews page includes',
      lead: 'It works without signing in to Google.',
      items: [
        {
          icon: MapPin,
          title: 'Search by name and link',
          body: 'Search for your business by name and pick the right result. The category and address help you find the correct business.',
        },
        {
          icon: Star,
          title: 'Rating and review count',
          body: 'Your average Google rating and total review count appear in the panel, along with up to 5 reviews Google shares.',
        },
        {
          icon: ClipboardList,
          title: '6-item profile check',
          body: 'Phone, website, opening hours, photos, business status and category are checked. Anything missing comes with a note on what to add.',
        },
        {
          icon: Link2,
          title: 'A ready review link',
          body: 'The Google review link for the business you pick is created automatically; there is no address to copy.',
        },
        {
          icon: QrCode,
          title: 'Part of your QR flow',
          body: 'At or above your threshold, customers go to the Google review screen through this link. Below it, they can write to you first, and the Google link stays on the same screen.',
        },
        {
          icon: MessageSquareReply,
          title: 'Replies from Google (needs approval)',
          body: 'Reading and replying to Google reviews in one inbox through a Business Profile connection depends on Google’s access approval and is not generally available yet.',
        },
      ],
    },
    steps: {
      eyebrow: 'How it works',
      title: 'Link your Google profile in four steps',
      items: [
        {
          title: 'Open Google reviews',
          body: 'On the Reviews page in the panel, switch the source to Google reviews.',
        },
        {
          title: 'Search for your business',
          body: 'Type your business name and pick your business from the results.',
        },
        {
          title: 'Read the checklist',
          body: 'See your rating, review count and what your profile is missing, then fill the gaps in your Google profile.',
        },
        {
          title: 'Print your QR code',
          body: 'Your review link is added to your QR flow. Put the QR code where customers easily see it.',
        },
      ],
    },
    facts: {
      eyebrow: 'In short',
      title: 'Google reviews at a glance',
      items: [
        { value: '6', label: 'Items in the profile checklist' },
        { value: '5', label: 'Most reviews Google shares' },
        { value: 'Not needed', label: 'Signing in with Google' },
        { value: 'Not stored', label: 'Google content; only the business ID is kept' },
      ],
    },
    sectors: {
      eyebrow: 'Industries',
      title: 'Who Google reviews matter to',
      lead: 'In most industries, Google is the first place customers look when they search for a business.',
      items: [
        { slug: 'restaurants', use: 'Someone looking for a nearby restaurant checks the rating and latest reviews first.' },
        { slug: 'hotels', use: 'Next to Booking.com and Tripadvisor, the Google rating shapes the booking decision too.' },
        { slug: 'healthcare', use: 'Patients choosing a clinic see its address, hours and reviews on Google.' },
        { slug: 'beauty-salon', use: 'Before booking, customers look at photos and reviews.' },
        { slug: 'retail', use: 'Store hours and location are read from the Google profile.' },
        { slug: 'delivery', use: 'Alongside the delivery apps, a Google rating builds trust too.' },
      ],
    },
    faq: {
      eyebrow: 'Frequently asked questions',
      title: 'Questions about Google reviews',
      items: [
        {
          q: 'How do I get my Google review link?',
          a: 'On the Google Reviews page in the panel, search for your business by name and pick it. The link is created automatically and added to your QR flow; there is no need to copy an address from Google Maps.',
        },
        {
          q: 'Do I need to sign in with my Google account?',
          a: 'No. Your rating, review count, up to 5 reviews Google shares and the profile checklist appear without signing in to Google.',
        },
        {
          q: 'Does Buaze store my Google reviews?',
          a: 'No. The rating, review text and reviewer details are read live from Google every time and are not stored. Buaze keeps only the Google ID of the business you picked and its review link.',
        },
        {
          q: 'Can I reply to Google reviews through Buaze?',
          a: 'Replying from the panel needs a Google Business Profile connection and Google’s access approval; this feature is not generally available yet. Where access is approved, replies can start from a Pulse AI draft, but you always approve and send them yourself.',
        },
        {
          q: 'Can Buaze hide or delete negative Google reviews?',
          a: 'No. Buaze does not delete, hide or change reviews on Google and does not offer rewards for reviews. At every rating, the customer can post a review wherever they want.',
        },
        {
          q: 'What does the profile checklist look at?',
          a: 'Phone number, website, opening hours, photos, business status (open, temporarily or permanently closed) and category. Anything missing or wrong comes with a note on what to do; you make the change in your Google profile.',
        },
      ],
      more: { href: `${base}/google-compliance`, label: 'Google review rules' },
    },
    related: {
      eyebrow: 'Related features',
      title: 'Works together with Google reviews',
      items: relatedFeatureLinks(['qr-codes', 'review-management', 'platform-links'], locale),
    },
    ctaTitle: 'Link your Google profile',
  };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) return {};
  return buildFeatureMetadata({ locale, slug: SLUG, ...META[locale] });
}

export default async function FeatureGoogleReviewsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) notFound();
  return (
    <FeaturePageLayout
      locale={locale}
      slug={SLUG}
      planNote={{ everyPlan: true, trial: false, extra: { tr: 'Profil kontrolü her pakette var; panelden Google yorumlarına yanıt yazmak yalnızca Zincir paketinde ve Google erişimi açıldığında kullanılabilir, ücretsiz deneme bunu kapsamaz.', en: 'The profile check is in every plan; replying to Google reviews from the panel is only on the Scale plan and once Google access is enabled, and the free trial does not include it.' } }}
      copy={getCopy(locale)}
      mock={<GoogleProfileMock locale={locale} />}
      schema={SCHEMA[locale]}
      scenes={[{ figure: 'google-profile' }]}
    />
  );
}
