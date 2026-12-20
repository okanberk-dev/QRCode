import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Activity, MapPin, MessageSquareReply, Sparkles, Star, Users } from 'lucide-react';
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
//
// The panel's "Google İşletme Profili" page adds "Google işletme sağlığı": a
// score from the profile (rating, review count, phone, website, hours,
// photos, category) and your replies, for every plan; "AI ile analiz et"
// turns it into a short prioritised plan and needs the AI analytics module
// (an add-on on Genel, included in Franchise). Google review texts are never sent to
// the AI, and the AI runs only when the owner presses the button (§5.1.2, §15).

const SLUG = 'google-reviews';

const META = {
  tr: {
    title: 'Google yorumları: profil sağlığı ve yorum bağlantısı',
    description:
      'İşletmenizi adıyla arayın; Google puanınızı, yorum sayınızı ve Google işletme sağlığı skorunu görün. Google yorum bağlantınız ve QR kodunuz hazır olur.',
  },
  en: {
    title: 'Google reviews: profile health and Google review link',
    description:
      'Search for your business by name to see your Google rating, review count and Google profile health score. Your Google review link and QR code are ready.',
  },
} as const;

const SCHEMA: Record<FeatureLocale, FeatureSchemaInfo> = {
  tr: {
    name: 'Google yorumları',
    serviceType: 'Google işletme profili sağlığı, analizi ve Google yorum bağlantısı',
    howToName: 'Google yorum bağlantısı ve profil kontrolü nasıl yapılır',
  },
  en: {
    name: 'Google reviews',
    serviceType: 'Google Business Profile health check, analysis and Google review link',
    howToName: 'How to get your Google review link and check your profile',
  },
};

function getCopy(locale: FeatureLocale): FeaturePageCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      eyebrow: 'Google yorumları',
      title: 'Google yorumlarınız ve profiliniz tek bakışta',
      lead: 'İşletmenizi adıyla arayıp seçin; panelin Google İşletme Profili sayfasında Google puanınız, yorum sayınız ve Google işletme sağlığı skorunuz görünür. Google yorum bağlantınız da hazır olur, QR kodunuz müşteriyi doğrudan yorum ekranına götürür.',
      secondary: { href: `${base}/solutions/google-profile-check`, label: 'Profilinizi ücretsiz analiz edin' },
      mockCaption:
        'Örnek ekran: Google profil özeti; puan, yorum sayısı ve profil kontrol listesi görünüyor.',
      definition: {
        eyebrow: 'Tanım',
        title: 'Google yorum bağlantısı nedir?',
        paragraphs: [
          'Google yorum bağlantısı, müşterinin tek dokunuşla işletmenizin Google yorum yazma ekranını açtığı adrestir. Müşteri Google Haritalar’da işletmenizi aramak zorunda kalmaz.',
          'Buaze’de bağlantıyı elle kopyalamazsınız: işletmenizi adıyla arayıp listeden seçtiğinizde bağlantı otomatik oluşur ve QR akışınıza eklenir. Aynı ekranda Google puanınızı, yorum sayınızı ve Google’ın paylaştığı en fazla 5 yorumu görürsünüz.',
          'Profil kontrol listesi telefon, web sitesi, çalışma saatleri, fotoğraflar, işletme durumu ve kategori maddelerini tek tek gösterir; eksik olanın yanında ne yapmanız gerektiği yazar.',
          'Google işletme sağlığı bu bilgileri tek bir skorda toplar: puanınız, yorum sayınız, profilinizin eksiksiz olması, QR ile gelen puanlarınız ve yorumlara yanıt vermeniz skoru belirler. “AI ile analiz et” düğmesine bastığınızda yapay zekâ bu tabloyu kısa, öncelik sıralı bir yapılacaklar listesine çevirir.',
        ],
        note: 'Bu bilgiler Google’dan her açılışta canlı okunur ve Buaze’de saklanmaz; saklanan tek bilgi işletmenizin Google kimliğidir. Google yorum metinleri yapay zekâya gönderilmez. Google yorumlarına panelden yanıt vermek Google İşletme Profili bağlantısı ve Google’ın erişim onayı gerektirir; bu özellik şu an genel kullanıma açık değildir.',
      },
      capabilities: {
        eyebrow: 'Neler var',
        title: 'Google İşletme Profili sayfasında neler var',
        lead: 'Panelde Google İşletme Profili sayfası profilinizi, yorumlarınızı ve Google işletme sağlığını bir arada gösterir. Google hesabınızla giriş yapmadan çalışır.',
        items: [
          {
            icon: MapPin,
            title: 'Adla bağlayın, yorum bağlantısı hazır',
            body: 'İşletmenizi adıyla arayıp doğru sonucu seçin. Google yorum yazma bağlantısı kendiliğinden oluşur ve QR akışınıza eklenir: eşik ve üzerindeki puanlarda müşteri bu bağlantıyla Google yorum ekranına gider, eşiğin altında önce size yazabilir ve Google bağlantısı aynı ekranda görünür.',
          },
          {
            icon: Star,
            title: 'Puan, yorum sayısı ve yorumlar',
            body: 'Google’daki ortalama puanınız ve toplam yorum sayınız panelde görünür; Google’ın paylaştığı en fazla 5 yorumu da okursunuz.',
          },
          {
            icon: Activity,
            title: 'Google işletme sağlığı',
            body: 'Google puanınız ve yorum sayınız; profilinizdeki telefon, web sitesi, çalışma saatleri, fotoğraflar ve kategori; QR ile gelen puanlarınız ve yorumlara yanıtlarınız tek bir sağlık skorunda toplanır. Eksik maddenin yanında ne yapmanız gerektiği yazar. Her pakette açıktır.',
          },
          {
            icon: Sparkles,
            title: 'AI ile analiz et',
            body: 'Düğmeye bastığınızda yapay zekâ sağlık puanınızı, profilinizdeki eksikleri ve yorum sayılarını kısa, öncelik sıralı bir yapılacaklar listesine çevirir. Yapay zekâya yalnız bunlar gider; yorum metinleri, Google puanınız ve iletişim bilgileriniz gönderilmez. AI analitik modülü gerekir: deneme süresinde açıktır, Franchise paketinde vardır, Genel pakete aylık modül olarak eklenir.',
          },
          {
            icon: Users,
            title: 'Yakındaki işletmeler',
            body: 'Tek düğmeyle 1,5 km içindeki aynı türden popüler işletmelerin Google puanı ve yorum sayısı sizinkiyle yan yana görünür; ortalamaya göre nerede olduğunuz yazar. Bilgi Google Maps’ten canlı alınır, kaydedilmez.',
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
            title: 'Google İşletme Profili sayfasını açın',
            body: 'Panelin menüsünde Google İşletme Profili sayfasını açın.',
          },
          {
            title: 'İşletmenizi arayın',
            body: 'İşletme adınızı yazın, sonuçlardan kendi işletmenizi seçin.',
          },
          {
            title: 'Sağlık skoruna bakın',
            body: 'Puanınızı, yorum sayınızı ve sağlık skorunu düşüren maddeleri görün; eksikleri Google profilinizden tamamlayın. İsterseniz “AI ile analiz et” ile önceliklerinizi sıralayın.',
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
          { value: 'Ücretsiz', label: 'Google işletme sağlığı skoru' },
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
          {
            q: 'Google işletme sağlığı skoru neye göre hesaplanır?',
            a: 'Google puanınız ve yorum sayınız; profilinizdeki telefon, web sitesi, çalışma saatleri, fotoğraflar ve kategori; QR ile gelen puanlarınız ve yorumlara yanıt vermeniz skoru belirler. Çalışmayan yorum bağlantıları önerilerde ayrıca gösterilir. Hesap her açılışta aynı kurallarla yapılır; skor her pakette ve 14 günlük denemede görünür.',
          },
          {
            q: '“AI ile analiz et” için hangi paket gerekir?',
            a: 'AI analizi AI analitik modülüyle çalışır: ücretsiz Genel pakete aylık ücretle tek başına eklenir, Franchise paketinde dahildir ve 14 günlük denemede açıktır. Analiz yalnız düğmeye bastığınızda hazırlanır. Yapay zekâya yalnız sağlık puanı, profildeki eksikler (var / yok) ve yorum sayıları gider; yorum metinleri, Google puanınız ve iletişim bilgileriniz gönderilmez.',
          },
        ],
        more: { href: `${base}/google-compliance`, label: 'Google yorum kuralları' },
      },
      related: {
        eyebrow: 'İlgili özellikler',
        title: 'Google yorumlarıyla birlikte çalışır',
        items: relatedFeatureLinks(['qr-codes', 'review-management', 'platform-links'], locale),
      },
      ctaTitle: 'Google profilinizin sağlığını görün',
    };
  }

  return {
    eyebrow: 'Google reviews',
    title: 'Your Google reviews and profile at a glance',
    lead: 'Search for your business by name and pick it; the panel’s Google Business Profile page shows your Google rating, review count and Google profile health score. Your Google review link is ready too, so your QR code takes customers straight to the review screen.',
    secondary: { href: `${base}/solutions/google-profile-check`, label: 'Check your profile for free' },
    mockCaption: 'Sample screen: the Google profile overview, with the rating, review count and the profile checklist.',
    definition: {
      eyebrow: 'Definition',
      title: 'What is a Google review link?',
      paragraphs: [
        'A Google review link opens your business’s Google review screen in one tap. The customer does not have to search for you on Google Maps first.',
        'In Buaze you never copy the link by hand: search for your business by name, pick it from the list, and the link is created and added to your QR flow. The same screen shows your Google rating, review count and up to 5 reviews Google shares.',
        'The profile checklist covers phone, website, opening hours, photos, business status and category, and tells you what to fix next to anything missing.',
        'Google profile health brings this together in one score: your rating, your review count, how complete your profile is, your QR ratings and whether you reply to reviews. Press “Analyse with AI” and the AI turns it into a short, prioritised to-do list.',
      ],
      note: 'This information is read live from Google every time and is not stored in Buaze; the only thing stored is your business’s Google ID. Google review texts are not sent to the AI. Replying to Google reviews from the panel needs a Google Business Profile connection and Google’s access approval, and is not generally available yet.',
    },
    capabilities: {
      eyebrow: 'What you get',
      title: 'What the Google Business Profile page includes',
      lead: 'The panel’s Google Business Profile page shows your profile, your reviews and your Google profile health together. It works without signing in to Google.',
      items: [
        {
          icon: MapPin,
          title: 'Link by name, review link ready',
          body: 'Search for your business by name and pick the right result. The Google review link is created automatically and added to your QR flow: at or above your threshold, customers go to the Google review screen through it; below it, they can write to you first and the Google link stays on the same screen.',
        },
        {
          icon: Star,
          title: 'Rating, review count and reviews',
          body: 'Your average Google rating and total review count appear in the panel, along with up to 5 reviews Google shares.',
        },
        {
          icon: Activity,
          title: 'Google profile health',
          body: 'Your Google rating and review count; the phone, website, opening hours, photos and category on your profile; your QR ratings and your replies to reviews add up to one health score. Anything missing comes with a note on what to do. It is in every plan.',
        },
        {
          icon: Sparkles,
          title: 'Analyse with AI',
          body: 'Press the button and the AI turns your health score, the gaps on your profile and your review counts into a short, prioritised to-do list. Only these go to the AI; review texts, your Google rating and your contact details are not sent. It needs the AI analytics module: on during the trial, included in Franchise, and a monthly add-on for the General plan.',
        },
        {
          icon: Users,
          title: 'Nearby businesses',
          body: 'One button puts the Google rating and review count of popular businesses of the same kind within 1.5 km next to yours, with where you stand against their average. Fetched live from Google Maps, never stored.',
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
          title: 'Open Google Business Profile',
          body: 'Open the Google Business Profile page from the panel menu.',
        },
        {
          title: 'Search for your business',
          body: 'Type your business name and pick your business from the results.',
        },
        {
          title: 'Check your health score',
          body: 'See your rating, review count and what lowers your health score, then fill the gaps in your Google profile. If you like, use “Analyse with AI” to put your priorities in order.',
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
        { value: 'Free', label: 'Google profile health score' },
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
        {
          q: 'How is the Google profile health score calculated?',
          a: 'Your Google rating and review count; the phone, website, opening hours, photos and category on your profile; your QR ratings and whether you reply to reviews set the score. Review links that do not work are shown separately in the suggestions. It is calculated with the same rules every time, and it shows on every plan and during the 14-day trial.',
        },
        {
          q: 'Which plan do I need for “Analyse with AI”?',
          a: 'The AI analysis runs on the AI analytics module: you add it to the free General plan for a monthly price, it is included in Franchise and it is on during the 14-day trial. The analysis is prepared only when you press the button. Only the health score, what is missing on your profile (yes / no) and review counts go to the AI; review texts, your Google rating and your contact details are not sent.',
        },
      ],
      more: { href: `${base}/google-compliance`, label: 'Google review rules' },
    },
    related: {
      eyebrow: 'Related features',
      title: 'Works together with Google reviews',
      items: relatedFeatureLinks(['qr-codes', 'review-management', 'platform-links'], locale),
    },
    ctaTitle: 'See how healthy your Google profile is',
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
      planNote={{
        everyPlan: true,
        only: {
          tr: 'Profil kontrolü ve Google işletme sağlığı skoru ücretsiz Genel pakette ve 14 günlük denemede açıktır. “AI ile analiz et” AI analitik modülüyle çalışır: Genel pakete aylık ücretle eklenir, Franchise paketinde dahildir. Panelden Google yorumlarına yanıt yalnızca Franchise paketinde ve Google erişimi açıldığında kullanılabilir.',
          en: 'The profile check and the Google profile health score are in the free General plan and in the 14-day trial. “Analyse with AI” runs on the AI analytics module: you add it to General for a monthly price, and it is included in Franchise. Replying to Google reviews from the panel is only in the Franchise plan, once Google opens access.',
        },
      }}
      copy={getCopy(locale)}
      mock={<GoogleProfileMock locale={locale} />}
      schema={SCHEMA[locale]}
      scenes={[{ figure: 'google-profile' }]}
    />
  );
}
