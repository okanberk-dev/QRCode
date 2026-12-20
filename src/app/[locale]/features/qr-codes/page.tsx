import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BarChart3, Download, Palette, Printer, Tag, Workflow } from 'lucide-react';
import FeaturePageLayout, { type FeaturePageCopy, type FeatureSchemaInfo } from '@/components/marketing/FeaturePageLayout';
import { buildFeatureMetadata, isFeatureLocale, type FeatureLocale } from '@/lib/seo/feature-schema';
import { relatedFeatureLinks } from '../_components/feature-catalog';
import { QrStudioMock } from '../_components/mocks';

// /features/qr-codes — the feedback QR codes made in the panel. Facts from
// src/components/panel/qr/CreateQRWizard.tsx (3 steps: target → colour →
// preview; optional QR name up to 60 characters and table label up to 20;
// default flow or one platform; contrast warning), QRCard.tsx (PNG download,
// A5 PDF print, copy link, open the customer page), the public /r/[slug]
// flow (threshold, TR + EN), the QR point report (QrPerformanceCard: scans,
// ratings, rating rate per label; 7 / 30 / 90 days), the print kit
// (PrintKitDialog: table tent, A6 card, 6 cm sticker, check card; optional
// menu + Wi-Fi QR) and the branch report (QR scan counts). The
// static generator lives on /solutions/qr-generator; scans of that code are
// not tracked.

const SLUG = 'qr-codes';

const META = {
  tr: {
    title: 'QR kod ile yorum toplama: masa ve platform kodları',
    description:
      'Panelde masa, oda ya da platforma özel QR kod oluşturun; PNG indirin, A5 PDF yazdırın. Müşteri puan verir, geri bildirim panelinize düşer. 14 gün ücretsiz.',
  },
  en: {
    title: 'Collect reviews with QR codes per table and platform',
    description:
      'Create QR codes per table, room or review platform in the panel, download PNG or print an A5 PDF. Customers rate you and feedback reaches your panel.',
  },
} as const;

const SCHEMA: Record<FeatureLocale, FeatureSchemaInfo> = {
  tr: {
    name: 'Geri bildirim QR kodları',
    serviceType: 'QR kod ile müşteri yorumu ve geri bildirim toplama',
    howToName: 'Yorum toplamak için QR kod nasıl oluşturulur',
  },
  en: {
    name: 'Feedback QR codes',
    serviceType: 'Collecting customer reviews and feedback with QR codes',
    howToName: 'How to create a QR code for collecting reviews',
  },
};

function getCopy(locale: FeatureLocale): FeaturePageCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      eyebrow: 'QR kodları',
      title: 'QR kodla yorum toplayın, masaya ve platforma özel',
      lead: 'Panelde üç adımda QR kod oluşturun: hangi işletme ve masa için olduğunu, rengini ve müşterinin hangi yorum sayfasına gideceğini seçin. PNG olarak indirin ya da A5 PDF olarak yazdırın.',
      secondary: { href: `${base}/how-it-works`, label: 'Akışı adım adım görün' },
      mockCaption:
        'Örnek ekran: QR oluşturma sihirbazının önizleme adımı; masa etiketi, seçilen platform ve indirme düğmeleri görünüyor.',
      definition: {
        eyebrow: 'Tanım',
        title: 'Geri bildirim QR kodu nedir?',
        paragraphs: [
          'Geri bildirim QR kodu, müşterinin telefon kamerasıyla okuttuğunda işletmenize ait puan sayfasını açan karekoddur. Uygulama gerekmez; sayfa tarayıcıda Türkçe ya da İngilizce açılır.',
          'Müşteri puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda (varsayılan 5 yıldız) seçtiğiniz platformun yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda görünür.',
          'Panelde oluşturduğunuz kod işletmenize bağlıdır: masa etiketi geri bildirimle birlikte gelir, okutmalar şube raporunda sayılır. Platform bağlantınızı ya da eşiğinizi değiştirdiğinizde aynı kod yeni ayarla çalışır, yeniden baskı gerekmez.',
        ],
        note: 'Hesap açmadan statik bir QR kod da oluşturabilirsiniz; ücretsiz QR kod oluşturucunun kodları tek bir bağlantıyı açar ve okutmaları takip edilmez.',
      },
      capabilities: {
        eyebrow: 'Neler var',
        title: 'QR kodlarında neler var',
        lead: 'Kodu nereye koyacağınıza ve müşteriyi nereye göndereceğinize siz karar verirsiniz.',
        items: [
          {
            icon: Tag,
            title: 'Masa ve oda etiketi',
            body: 'Her koda en fazla 20 karakterlik bir etiket ekleyin (A1, Teras-3, Oda-204 gibi). Etiket, o koddan gelen geri bildirimin yanında görünür; sorunun hangi masada olduğunu bilirsiniz.',
          },
          {
            icon: Workflow,
            title: 'Varsayılan akış ya da tek platform',
            body: 'Kod varsayılan akışı açabilir ya da müşteriyi doğrudan seçtiğiniz platforma gönderebilir: paket servis için Yemeksepeti, otel için Booking.com gibi. Platform listesi, bağlantısını eklediğiniz platformlardan gelir.',
          },
          {
            icon: Palette,
            title: 'Renk ve okunurluk kontrolü',
            body: 'Kodun koyu ve açık rengini markanıza göre seçin. Kontrast okutmayı zorlaştıracak kadar düşükse sihirbaz sizi uyarır.',
          },
          {
            icon: Download,
            title: 'İndirme ve paylaşma',
            body: 'Kodu yüksek çözünürlüklü PNG ya da A5 PDF olarak alın; açtığı bağlantıyı kopyalayıp mesajla paylaşın, müşterinin göreceği sayfayı panelden açıp deneyin.',
          },
          {
            icon: Printer,
            title: 'Masa kartı, çıkartma ve Wi-Fi',
            body: 'Aynı kodu masa üçgeni, A6 masa kartı, 6 cm çıkartma ya da adisyon kabı kartı olarak A4’e dizip yazdırın. İsterseniz yanına menü QR’ı ve misafirin ağa bağlanacağı Wi-Fi QR’ı eklenir; Wi-Fi puan vermeye bağlı değildir.',
          },
          {
            icon: BarChart3,
            title: 'Hangi QR çalışıyor?',
            body: 'Her etiketin son 7, 30 ya da 90 gündeki okutma, puan ve puan verme oranı yan yana görünür. Hiç okutulmayan ya da düşük puan getiren nokta ayrıca belirtilir.',
          },
        ],
      },
      steps: {
        eyebrow: 'Nasıl çalışır',
        title: 'Üç adımda QR kod',
        items: [
          {
            title: 'Hedefi seçin',
            body: 'İşletmeyi seçin, isterseniz koda bir ad ve masa etiketi verin. Kodun varsayılan akışı mı yoksa belirli bir platformu mu açacağına karar verin.',
          },
          {
            title: 'Rengi ayarlayın',
            body: 'Koyu ve açık rengi seçin; okunurluk düşükse uyarı görürsünüz.',
          },
          {
            title: 'Önizleyip indirin',
            body: 'Kodun açtığı bağlantıyı kontrol edin, PNG indirin ya da A5 PDF olarak yazdırın.',
          },
          {
            title: 'Yerleştirip izleyin',
            body: 'Kodu müşterinin kolayca göreceği yere koyun. Geri bildirimler gelen kutusuna düşer; her etiketin okutma ve puanlarını QR sayfasındaki raporda görürsünüz.',
          },
        ],
      },
      facts: {
        eyebrow: 'Kısaca',
        title: 'QR kodları bir bakışta',
        items: [
          { value: '3 adım', label: 'Hedef, renk ve önizleme' },
          { value: '10', label: 'Kodun gönderebileceği yorum platformu' },
          { value: '4 baskı', label: 'Masa üçgeni, masa kartı, çıkartma, adisyon kartı' },
          { value: 'TR + EN', label: 'Müşterinin gördüğü sayfa' },
        ],
      },
      sectors: {
        eyebrow: 'Sektörler',
        title: 'QR kodu nereye koymalı',
        lead: 'Kodun en çok okutulduğu yer sektörden sektöre değişir.',
        items: [
          { slug: 'restaurants', use: 'Masa kartı, adisyon ve hesap fişi; masa etiketiyle.' },
          { slug: 'delivery', use: 'Paketin içine konan kart; doğrudan Yemeksepeti, Getir veya Uber Eats Trendyol Go.' },
          { slug: 'hotels', use: 'Resepsiyon, oda ve kahvaltı salonu; oda etiketiyle.' },
          { slug: 'healthcare', use: 'Kayıt masası ve bekleme alanı.' },
          { slug: 'beauty-salon', use: 'Kasa ve ayna önü.' },
          { slug: 'retail', use: 'Kasa, fiş ve poşet.' },
        ],
      },
      faq: {
        eyebrow: 'Sık sorulan sorular',
        title: 'QR kodları hakkında sorular',
        items: [
          {
            q: 'Panelde oluşturduğum QR kod ile ücretsiz QR kod oluşturucu arasındaki fark ne?',
            a: 'Ücretsiz oluşturucu tek bir bağlantıyı açan statik bir kod üretir; okutmaları takip edilmez ve geri bildirim toplamaz. Panelde oluşturduğunuz kod işletmenize bağlıdır: müşteri puan verir, geri bildirim panelinize düşer, masa etiketi ve okutma sayısı kayda geçer.',
          },
          {
            q: 'Platform bağlantımı değiştirirsem QR kodu yeniden basmam gerekir mi?',
            a: 'Hayır. Kod işletmenizin puan sayfasını açar; müşterinin gönderileceği platform bağlantısı panelden okunur. Bağlantıyı ya da eşiği değiştirdiğinizde basılı kodlar yeni ayarla çalışır.',
          },
          {
            q: 'Her masa için ayrı QR kod oluşturmalı mıyım?',
            a: 'Zorunlu değil. Tek bir kod da yeterlidir; masa etiketi kullanırsanız geri bildirimin hangi masadan geldiğini görürsünüz. Etiket en fazla 20 karakter olabilir.',
          },
          {
            q: 'QR kod müşteriyi doğrudan Google’a gönderebilir mi?',
            a: 'Evet. Kodu oluştururken belirli bir platformu seçerseniz müşteri puan verdikten sonra o platformun yorum sayfasına yönlendirilir. Google için işletmenizi adıyla arayıp seçmeniz yeterlidir; yorum bağlantısı otomatik oluşur.',
          },
          {
            q: 'Düşük puan veren müşteri herkese açık yorum yazabilir mi?',
            a: 'Evet. Eşiğinizin altındaki puanlarda müşteri önce size özel geri bildirim yazabilir; seçtiğiniz platformun herkese açık yorum bağlantısı aynı ekranda görünür. Buaze yorum silmez, gizlemez veya değiştirmez.',
          },
          {
            q: 'QR kodum kaç kez okutuldu, görebilir miyim?',
            a: 'Evet. Şube raporunda her işletmenin seçtiğiniz dönemdeki QR okutma sayısı, gelen puanlar ve platform yönlendirmeleri yan yana görünür.',
          },
        ],
        more: { href: `${base}/faq`, label: 'Tüm soruları görün' },
      },
      related: {
        eyebrow: 'İlgili özellikler',
        title: 'QR kodlarıyla birlikte çalışır',
        items: relatedFeatureLinks(['review-management', 'platform-links', 'qr-generator'], locale),
      },
      ctaTitle: 'İlk QR kodunuzu oluşturun',
    };
  }

  return {
    eyebrow: 'QR codes',
    title: 'Collect reviews with QR codes, per table and platform',
    lead: 'Create a QR code in the panel in three steps: pick the business and table, the colours and the review page the customer is sent to. Download it as PNG or print it as an A5 PDF.',
    secondary: { href: `${base}/how-it-works`, label: 'See the flow step by step' },
    mockCaption:
      'Sample screen: the preview step of the QR wizard, with a table label, the chosen platform and the download buttons.',
    definition: {
      eyebrow: 'Definition',
      title: 'What is a feedback QR code?',
      paragraphs: [
        'A feedback QR code opens your business’s rating page when a customer scans it with their phone camera. No app is needed; the page opens in the browser in Turkish or English.',
        'The customer gives a rating. At or above the threshold you set (5 stars by default), your chosen platform’s review page opens; below it, the customer can first send you private feedback, and the public review link is shown on the same screen.',
        'A code made in the panel belongs to your business: the table label arrives with the feedback and scans are counted in the branch report. When you change your platform link or threshold, the same code follows the new setting, so there is nothing to reprint.',
      ],
      note: 'You can also make a static QR code without an account; codes from the free QR code generator open a single link and their scans are not tracked.',
    },
    capabilities: {
      eyebrow: 'What you get',
      title: 'What the QR codes include',
      lead: 'You decide where the code goes and where it sends the customer.',
      items: [
        {
          icon: Tag,
          title: 'Table and room labels',
          body: 'Add a label of up to 20 characters to each code (A1, Terrace-3, Room-204). The label appears next to feedback from that code, so you know which table it came from.',
        },
        {
          icon: Workflow,
          title: 'Default flow or one platform',
          body: 'A code can open the default flow or send the customer straight to one platform: Yemeksepeti for delivery, Booking.com for a hotel. The list comes from the platforms whose links you added.',
        },
        {
          icon: Palette,
          title: 'Colours with a readability check',
          body: 'Pick the dark and light colours of the code to match your brand. If the contrast is too low to scan reliably, the wizard warns you.',
        },
        {
          icon: Download,
          title: 'Download and share',
          body: 'Get the code as a high-resolution PNG or an A5 PDF, copy the link it opens to share it in a message, and open the customer’s page from the panel to try it.',
        },
        {
          icon: Printer,
          title: 'Table cards, stickers and Wi-Fi',
          body: 'Print the same code as a table tent, A6 table cards, 6 cm stickers or check presenter cards laid out on A4. A menu QR and a Wi-Fi QR guests use to join your network can sit next to it; the Wi-Fi is never tied to rating.',
        },
        {
          icon: BarChart3,
          title: 'Which QR is working?',
          body: 'Scans, ratings and the rating rate of every label over the last 7, 30 or 90 days, side by side. A point that is never scanned or brings low ratings is called out.',
        },
      ],
    },
    steps: {
      eyebrow: 'How it works',
      title: 'A QR code in three steps',
      items: [
        {
          title: 'Choose the target',
          body: 'Pick the business and, if you like, give the code a name and a table label. Decide whether it opens the default flow or one platform.',
        },
        {
          title: 'Set the colours',
          body: 'Choose the dark and light colours; you get a warning if readability is low.',
        },
        {
          title: 'Preview and download',
          body: 'Check the link the code opens, then download a PNG or print an A5 PDF.',
        },
        {
          title: 'Place it and follow up',
          body: 'Put the code where customers easily see it. Feedback arrives in your inbox; scans and ratings per label show up in the report on the QR page.',
        },
      ],
    },
    facts: {
      eyebrow: 'In short',
      title: 'QR codes at a glance',
      items: [
        { value: '3 steps', label: 'Target, colours and preview' },
        { value: '10', label: 'Review platforms a code can send to' },
        { value: '4 prints', label: 'Table tent, table card, sticker, check card' },
        { value: 'TR + EN', label: 'The page the customer sees' },
      ],
    },
    sectors: {
      eyebrow: 'Industries',
      title: 'Where to put the QR code',
      lead: 'Where a code gets scanned most depends on your industry.',
      items: [
        { slug: 'restaurants', use: 'Table cards, bills and receipts, with a table label.' },
        { slug: 'delivery', use: 'A card in the order bag, straight to Yemeksepeti, Getir or Uber Eats Trendyol Go.' },
        { slug: 'hotels', use: 'Reception, rooms and the breakfast room, with a room label.' },
        { slug: 'healthcare', use: 'The front desk and the waiting area.' },
        { slug: 'beauty-salon', use: 'The till and by the mirror.' },
        { slug: 'retail', use: 'The till, receipts and bags.' },
      ],
    },
    faq: {
      eyebrow: 'Frequently asked questions',
      title: 'Questions about QR codes',
      items: [
        {
          q: 'How is a panel QR code different from the free QR code generator?',
          a: 'The free generator makes a static code that opens a single link; its scans are not tracked and it does not collect feedback. A code made in the panel belongs to your business: customers rate you, feedback reaches your panel, and the table label and scan count are recorded.',
        },
        {
          q: 'Do I need to reprint the QR code if I change my platform link?',
          a: 'No. The code opens your business’s rating page, and the platform link the customer is sent to is read from the panel. When you change the link or the threshold, printed codes follow the new setting.',
        },
        {
          q: 'Should I create a separate QR code for every table?',
          a: 'It is not required. One code is enough; with table labels you also see which table the feedback came from. A label can be up to 20 characters long.',
        },
        {
          q: 'Can a QR code send customers straight to Google?',
          a: 'Yes. If you pick a platform when creating the code, the customer is sent to that platform’s review page after rating. For Google, search for your business by name and pick it; the review link is created automatically.',
        },
        {
          q: 'Can a customer who gives a low rating still post a public review?',
          a: 'Yes. Below your threshold, the customer can first send you private feedback, and your chosen platform’s public review link is shown on the same screen. Buaze does not delete, hide or change reviews.',
        },
        {
          q: 'Can I see how many times my QR code was scanned?',
          a: 'Yes. The branch report shows each business’s QR scans, ratings and platform redirects for the period you pick, side by side.',
        },
      ],
      more: { href: `${base}/faq`, label: 'See all questions' },
    },
    related: {
      eyebrow: 'Related features',
      title: 'Works together with QR codes',
      items: relatedFeatureLinks(['review-management', 'platform-links', 'qr-generator'], locale),
    },
    ctaTitle: 'Create your first QR code',
  };
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) return {};
  return buildFeatureMetadata({ locale, slug: SLUG, ...META[locale] });
}

export default async function FeatureQrCodesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) notFound();
  return (
    <FeaturePageLayout
      locale={locale}
      slug={SLUG}
      planNote={{ everyPlan: true }}
      copy={getCopy(locale)}
      mock={<QrStudioMock locale={locale} />}
      schema={SCHEMA[locale]}
      scenes={[{ figure: 'qr-flow' }, { figure: 'qr-report' }]}
    />
  );
}
