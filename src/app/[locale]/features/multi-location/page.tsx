import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeftRight, FileChartColumn, Gift, Link2, Table2, UsersRound } from 'lucide-react';
import FeaturePageLayout, { type FeaturePageCopy, type FeatureSchemaInfo } from '@/components/marketing/FeaturePageLayout';
import { buildFeatureMetadata, isFeatureLocale, type FeatureLocale } from '@/lib/seo/feature-schema';
import { businessLimitsSentence, catalogBusinessLimits } from '@/lib/plan-catalog';
import { relatedFeatureLinks } from '../_components/feature-catalog';
import { BranchesMock } from '../_components/mocks';

// /features/multi-location — several businesses in one account. Facts from
// src/components/dashboard/BusinessSwitcher.tsx (search from 5 businesses,
// recent from 6), /dashboard/restaurants (30-day reviews, rating, pending low
// ratings, link health, last review, "Needs attention" tab), the branch
// report /dashboard/restaurants/report (7/30/90 days, reviews, rating and
// change, low ratings and reply rate, QR scans, platform redirects, broken
// links, print/PDF), the platforms "All businesses" matrix + apply a social
// link to other businesses (CLAUDE.md §19.4.6), team roles (manager, staff,
// viewer; per-business access) and the loyalty chain card (§61). Business
// limits come from src/lib/plan-catalog.ts: today 1 / 3 / 10 included and
// +2 / +6 / +20 paid extra businesses, so 3 / 9 / 30 at most (CLAUDE.md §15.2).

const SLUG = 'multi-location';

const LIMITS = catalogBusinessLimits();
/** The largest plan, for the "at a glance" figure. */
const TOP_TIER = LIMITS.tiers[LIMITS.tiers.length - 1];

const META = {
  tr: {
    title: 'Çok şubeli işletme ve franchise için yorum yönetimi',
    description:
      'Tüm şubelerinizi tek hesaptan yönetin: işletmeler tablosu, yazdırılabilir şube raporu, tüm platform bağlantıları tek ekranda ve şubeye göre ekip yetkisi.',
  },
  en: {
    title: 'Multi-location and franchise review management',
    description:
      'Run every location from one account: a businesses table, a printable branch report, all platform links on one screen and team access per location.',
  },
} as const;

const SCHEMA: Record<FeatureLocale, FeatureSchemaInfo> = {
  tr: {
    name: 'Çok şubeli işletmeler',
    serviceType: 'Çok şubeli işletme ve franchise için müşteri geri bildirimi yönetimi',
    howToName: 'Birden fazla şube tek hesapta nasıl yönetilir',
  },
  en: {
    name: 'Multi-location businesses',
    serviceType: 'Customer feedback management for multi-location businesses and franchises',
    howToName: 'How to manage several locations in one account',
  },
};

function getCopy(locale: FeatureLocale): FeaturePageCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      eyebrow: 'Çok şubeli işletmeler',
      title: 'Çok şubeli işletmeler için tek panel',
      lead: 'Şubeler arasında tek tıkla geçin, hangi şubenin ilgi beklediğini işletmeler tablosunda görün, dönem raporunu PDF olarak paylaşın. Ekibinize yalnızca kendi şubelerini açın.',
      secondary: { href: `${base}/pricing`, label: 'Paketleri karşılaştırın' },
      mockCaption:
        'Örnek ekran: işletmeler tablosu; her şubenin yorum sayısı, puanı, bekleyen düşük puanları ve bağlantı durumu görünüyor.',
      definition: {
        eyebrow: 'Tanım',
        title: 'Çok şubeli işletmede yorum yönetimi nasıl işler?',
        paragraphs: [
          'Her şubenin kendi QR kodu, kendi yorum platformu bağlantıları ve kendi gelen kutusu vardır; ama hepsi aynı hesaptadır. Panelin üstündeki işletme seçiciyle aralarında geçersiniz; açık olan sayfa yeni şubeyle yeniden yüklenir.',
          'İşletmeler tablosu tüm şubeleri tek listede toplar: son 30 gündeki yorum sayısı, ortalama puan, okunmamış düşük puanlar, bağlantı sağlığı ve son yorum tarihi. "Dikkat" sekmesi yalnızca bir şeyin beklediği şubeleri gösterir.',
          'Şube raporu seçtiğiniz dönemde her şubenin rakamlarını aynı tabloda verir; yönetim toplantısı ya da franchise sahibi için yazdırıp PDF olarak kaydedebilirsiniz.',
        ],
        note: businessLimitsSentence('tr'),
      },
      capabilities: {
        eyebrow: 'Neler var',
        title: 'Şubeleri yönetmek için neler var',
        lead: 'Her şube ayrı izlenir, hepsi aynı yerden yönetilir.',
        items: [
          {
            icon: ArrowLeftRight,
            title: 'İşletme seçici',
            body: 'Panelin her sayfasında şubeler arasında geçin. Beş şubeden sonra arama, altı şubeden sonra son kullanılanlar listesi açılır.',
          },
          {
            icon: Table2,
            title: 'İşletmeler tablosu',
            body: 'Her şubenin son 30 gündeki yorum sayısı, ortalama puanı, bekleyen düşük puanları, platform bağlantı durumu ve son yorumu yan yana. Sütunlara göre sıralayın, tek tıkla o şubenin paneline geçin.',
          },
          {
            icon: FileChartColumn,
            title: 'Şube raporu',
            body: 'Son 7, 30 ya da 90 gün için her şubenin yorum sayısı, puanı ve değişimi, düşük puan ve yanıt oranı, QR okutmaları, platform yönlendirmeleri ve bozuk bağlantıları. Yazdırın ya da PDF olarak kaydedin.',
          },
          {
            icon: Link2,
            title: 'Tüm platform bağlantıları',
            body: 'Hangi şubenin hangi yorum platformunda bağlantısı olduğunu ve hangilerinde sorun çıktığını tek tabloda görün. Instagram, Facebook veya WhatsApp bağlantısını diğer şubelere tek seferde uygulayın.',
          },
          {
            icon: UsersRound,
            title: 'Şubeye göre ekip yetkisi',
            body: 'Ekip arkadaşlarınızı yönetici, personel veya görüntüleyici rolüyle davet edin ve hangi şubeleri göreceklerini seçin. Şube müdürü yalnızca kendi şubesini yönetir.',
          },
          {
            icon: Gift,
            title: 'Şubelerde tek sadakat kartı',
            body: 'Sadakat kartını ana işletmede kurun, diğer şubeleri bağlayın. Müşteri aynı kartla her şubede damga ya da puan kazanır; işlem hangi şubede yapıldıysa o şube kayda geçer.',
          },
        ],
      },
      steps: {
        eyebrow: 'Nasıl çalışır',
        title: 'Şubelerinizi dört adımda bağlayın',
        items: [
          {
            title: 'Şubeleri ekleyin',
            body: 'Her şube için işletme oluşturun; adını, şehrini ve yorum platformu bağlantılarını girin.',
          },
          {
            title: 'QR kodlarını basın',
            body: 'Her şubenin kendi QR kodunu oluşturun; geri bildirim doğru şubenin gelen kutusuna düşer.',
          },
          {
            title: 'Ekibi davet edin',
            body: 'Şube müdürlerini ve personeli davet edin, her birine yalnızca kendi şubelerini açın.',
          },
          {
            title: 'Tabloyu ve raporu izleyin',
            body: 'İşletmeler tablosunda ilgi bekleyen şubeleri görün; dönem sonunda şube raporunu PDF olarak paylaşın.',
          },
        ],
      },
      facts: {
        eyebrow: 'Kısaca',
        title: 'Çok şubeli kullanım bir bakışta',
        items: [
          { value: String(LIMITS.max), label: `Ek işletmeyle ${TOP_TIER.nameTr} paketindeki işletme sınırı` },
          { value: '7 / 30 / 90', label: 'Şube raporu dönemleri (gün)' },
          { value: '3', label: 'Ekip rolü: yönetici, personel, görüntüleyici' },
          { value: 'PDF', label: 'Şube raporunu yazdırma ve paylaşma' },
        ],
      },
      sectors: {
        eyebrow: 'Sektörler',
        title: 'Hangi zincirler için uygun',
        lead: 'Şubeleri olan her işletme aynı yapıyı kullanır.',
        items: [
          { slug: 'restaurants', use: 'Restoran ve kafe zincirleri; şube başına masa QR kodu.' },
          { slug: 'delivery', use: 'Birden çok mutfağı olan paket servis markaları.' },
          { slug: 'hotels', use: 'Otel grupları; her tesisin kendi Booking.com ve Google bağlantısı.' },
          { slug: 'healthcare', use: 'Birden fazla şubesi olan klinikler.' },
          { slug: 'beauty-salon', use: 'Kuaför ve güzellik salonu zincirleri.' },
          { slug: 'retail', use: 'Mağaza zincirleri; şube başına kasa QR kodu.' },
        ],
      },
      faq: {
        eyebrow: 'Sık sorulan sorular',
        title: 'Çok şubeli kullanım hakkında sorular',
        items: [
          {
            q: 'Bir hesapta kaç işletme yönetebilirim?',
            a: `${businessLimitsSentence('tr')} Deneme süresinde işletme sınırı uygulanmaz.`,
          },
          {
            q: 'Şube müdürüm diğer şubelerin yorumlarını görür mü?',
            a: 'Hayır, siz izin vermedikçe görmez. Ekip arkadaşını davet ederken hangi şubelere erişeceğini seçersiniz; panel ona yalnızca bu şubeleri gösterir.',
          },
          {
            q: 'Her şubenin ayrı Google bağlantısı olabilir mi?',
            a: 'Evet. Her şube kendi Google işletme profiline ve kendi yorum platformu bağlantılarına sahiptir; müşteri hangi şubenin QR kodunu okutursa o şubenin yorum sayfasına gider.',
          },
          {
            q: 'Tüm şubelerin raporunu tek seferde alabilir miyim?',
            a: 'Evet. Şube raporu seçtiğiniz dönemde tüm şubelerinizi aynı tabloda gösterir; tarayıcıdan yazdırıp PDF olarak kaydedebilirsiniz.',
          },
          {
            q: 'Sosyal medya bağlantılarını her şubeye tek tek girmem gerekir mi?',
            a: 'Hayır. Bir şubede kayıtlı Instagram, Facebook veya WhatsApp bağlantısını diğer şubelere tek seferde uygulayabilirsiniz. Yorum platformu bağlantıları ise her şube için ayrıdır, çünkü her şubenin kendi Google ve paket servis sayfası vardır.',
          },
          {
            q: 'Sadakat kartı tüm şubelerde geçerli mi?',
            a: 'İsterseniz evet. Kartı ana işletmede kurup diğer şubeleri bağladığınızda müşteri aynı kartı her şubede kullanır. Kartın ayarları ana işletmeden değiştirilir.',
          },
        ],
        more: { href: `${base}/pricing`, label: 'Paketleri görün' },
      },
      related: {
        eyebrow: 'İlgili özellikler',
        title: 'Çok şubeli kullanımla birlikte çalışır',
        items: relatedFeatureLinks(['analytics-reports', 'platform-links', 'loyalty'], locale),
      },
      ctaTitle: 'Şubelerinizi tek hesapta toplayın',
    };
  }

  return {
    eyebrow: 'Multi-location',
    title: 'One panel for all your locations',
    lead: 'Switch between locations in one click, see which one needs attention in the businesses table and share the period report as a PDF. Give your team access to their own locations only.',
    secondary: { href: `${base}/pricing`, label: 'Compare plans' },
    mockCaption:
      'Sample screen: the businesses table, with each location’s review count, rating, pending low ratings and link status.',
    definition: {
      eyebrow: 'Definition',
      title: 'How does review management work across locations?',
      paragraphs: [
        'Each location has its own QR code, its own review-platform links and its own inbox, but they all live in one account. You switch between them with the business switcher at the top of the panel, and the page you are on reloads for the new location.',
        'The businesses table lists every location in one place: reviews in the last 30 days, average rating, unread low ratings, link health and the date of the latest review. The "Needs attention" tab shows only the locations where something is waiting.',
        'The branch report puts every location’s numbers for the period you pick in one table; print it or save it as a PDF for a management meeting or a franchise owner.',
      ],
      note: businessLimitsSentence('en'),
    },
    capabilities: {
      eyebrow: 'What you get',
      title: 'What you get for running several locations',
      lead: 'Each location is tracked on its own and managed from the same place.',
      items: [
        {
          icon: ArrowLeftRight,
          title: 'Business switcher',
          body: 'Switch locations on every page of the panel. From five locations on you can search, and from six a list of recently used ones appears.',
        },
        {
          icon: Table2,
          title: 'Businesses table',
          body: 'Each location’s reviews in the last 30 days, average rating, pending low ratings, platform link status and latest review side by side. Sort by any column and jump to that location’s panel in one click.',
        },
        {
          icon: FileChartColumn,
          title: 'Branch report',
          body: 'For the last 7, 30 or 90 days: each location’s review count, rating and change, low ratings and reply rate, QR scans, platform redirects and broken links. Print it or save it as a PDF.',
        },
        {
          icon: Link2,
          title: 'All platform links',
          body: 'See in one table which location has a link on which review platform and where something is broken. Apply an Instagram, Facebook or WhatsApp link to your other locations in one go.',
        },
        {
          icon: UsersRound,
          title: 'Team access per location',
          body: 'Invite teammates as managers, staff or viewers and choose which locations they see. A branch manager runs only their own branch.',
        },
        {
          icon: Gift,
          title: 'One loyalty card for every location',
          body: 'Set up the loyalty card at the main business and link the other locations. Customers earn stamps or points with the same card everywhere, and each visit records the location where it happened.',
        },
      ],
    },
    steps: {
      eyebrow: 'How it works',
      title: 'Connect your locations in four steps',
      items: [
        {
          title: 'Add your locations',
          body: 'Create a business for each location and enter its name, city and review-platform links.',
        },
        {
          title: 'Print the QR codes',
          body: 'Create each location’s own QR code, so feedback lands in the right inbox.',
        },
        {
          title: 'Invite your team',
          body: 'Invite branch managers and staff and give each of them access to their own locations only.',
        },
        {
          title: 'Follow the table and the report',
          body: 'Spot the locations that need attention in the businesses table, and share the branch report as a PDF at the end of the period.',
        },
      ],
    },
    facts: {
      eyebrow: 'In short',
      title: 'Multi-location use at a glance',
      items: [
        { value: String(LIMITS.max), label: `Business limit on ${TOP_TIER.nameEn} with extra businesses` },
        { value: '7 / 30 / 90', label: 'Branch report periods (days)' },
        { value: '3', label: 'Team roles: manager, staff, viewer' },
        { value: 'PDF', label: 'Print and share the branch report' },
      ],
    },
    sectors: {
      eyebrow: 'Industries',
      title: 'Which chains it suits',
      lead: 'Every business with several locations uses the same setup.',
      items: [
        { slug: 'restaurants', use: 'Restaurant and café chains, with table QR codes per location.' },
        { slug: 'delivery', use: 'Delivery brands with several kitchens.' },
        { slug: 'hotels', use: 'Hotel groups, each property with its own Booking.com and Google link.' },
        { slug: 'healthcare', use: 'Clinics with several branches.' },
        { slug: 'beauty-salon', use: 'Hair and beauty salon chains.' },
        { slug: 'retail', use: 'Store chains, with a till QR code per location.' },
      ],
    },
    faq: {
      eyebrow: 'Frequently asked questions',
      title: 'Questions about multi-location use',
      items: [
        {
          q: 'How many businesses can I manage in one account?',
          a: `${businessLimitsSentence('en')} The business limit does not apply during the trial.`,
        },
        {
          q: 'Will my branch manager see other branches’ reviews?',
          a: 'Not unless you allow it. When you invite a teammate you choose which locations they can access, and the panel shows them only those.',
        },
        {
          q: 'Can each location have its own Google link?',
          a: 'Yes. Each location has its own Google Business Profile and its own review-platform links; customers who scan a location’s QR code go to that location’s review page.',
        },
        {
          q: 'Can I get a report for all locations at once?',
          a: 'Yes. The branch report shows all your locations for the period you pick in one table; print it from your browser or save it as a PDF.',
        },
        {
          q: 'Do I have to enter social media links for every location?',
          a: 'No. You can apply an Instagram, Facebook or WhatsApp link saved for one location to your other locations in one go. Review-platform links stay separate per location, because each location has its own Google and delivery pages.',
        },
        {
          q: 'Is the loyalty card valid at every location?',
          a: 'It can be. When you set up the card at the main business and link the other locations, customers use the same card everywhere. The card’s settings are changed at the main business.',
        },
      ],
      more: { href: `${base}/pricing`, label: 'See plans' },
    },
    related: {
      eyebrow: 'Related features',
      title: 'Works together with multi-location use',
      items: relatedFeatureLinks(['analytics-reports', 'platform-links', 'loyalty'], locale),
    },
    ctaTitle: 'Bring your locations into one account',
  };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) return {};
  return buildFeatureMetadata({ locale, slug: SLUG, ...META[locale] });
}

export default async function FeatureMultiLocationPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) notFound();
  return (
    <FeaturePageLayout
      locale={locale}
      slug={SLUG}
      planNote={{ minBusinesses: 2 }}
      copy={getCopy(locale)}
      scenes={[{ figure: 'branch-report' }, { figure: 'platform-links' }]}
      mock={<BranchesMock locale={locale} />}
      schema={SCHEMA[locale]}
    />
  );
}
