import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import FeaturePageLayout, { type FeaturePageCopy, type FeatureSchemaInfo } from '@/components/marketing/FeaturePageLayout';
import { buildFeatureMetadata, isFeatureLocale, type FeatureLocale } from '@/lib/seo/feature-schema';
import { relatedFeatureLinks } from '../_components/feature-catalog';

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
      title: 'QR kodla yorum toplayın, masaya ve platforma özel',
      lead: 'Panelde üç adımda QR kod oluşturun: hangi işletme ve masa için olduğunu, rengini ve müşterinin hangi yorum sayfasına gideceğini seçin. PNG olarak indirin ya da A5 PDF olarak yazdırın.',
      secondary: { href: `${base}/how-it-works`, label: 'Akışı adım adım görün' },
      definition: {
        title: 'Geri bildirim QR kodu nedir?',
        paragraphs: [
          'Geri bildirim QR kodu, müşteri telefon kamerasıyla okuttuğunda işletmenize ait puan sayfasını açan karekoddur. Uygulama gerekmez; sayfa tarayıcıda Türkçe ya da İngilizce açılır.',
          'Müşteri puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda (varsayılan 5 yıldız) seçtiğiniz platformun yorum sayfası açılır; eşiğin altında müşteri önce size özel geri bildirim yazabilir ve herkese açık yorum bağlantısı aynı ekranda görünür.',
          'Panelde oluşturduğunuz kod işletmenize bağlıdır: masa etiketi geri bildirimle birlikte kaydedilir, okutmalar panelin QR sayfasında etiket etiket sayılır. Platform bağlantınızı ya da eşiğinizi değiştirdiğinizde aynı kod yeni ayarla çalışır, yeniden baskı gerekmez.',
        ],
        note: 'Hesap açmadan statik bir QR kod da oluşturabilirsiniz; ücretsiz QR kod oluşturucunun kodları tek bir bağlantıyı açar ve okutmaları takip edilmez.',
      },
      capabilities: {
        title: 'QR kodlarında neler var',
        lead: 'Kodu nereye koyacağınıza ve müşteriyi nereye göndereceğinize siz karar verirsiniz.',
        items: [
          {
            title: 'Masa ve oda etiketi',
            body: 'Her koda en fazla 20 karakterlik bir etiket ekleyin (A1, Teras-3, Oda-204 gibi). Etiket düşük puan e-postasında, CSV dosyasında ve QR sayfasındaki raporda görünür; sorunun hangi masada olduğunu buradan bilirsiniz.',
          },
          {
            title: 'Varsayılan akış ya da tek platform',
            body: 'Kod varsayılan platformunuzu kullanabilir ya da tek bir platforma sabitlenebilir: paket servis için Yemeksepeti, otel için Booking.com gibi. Müşteri yine önce puan verir; eşik ve üzerindeki puanlarda o platformun yorum sayfası açılır.',
          },
          {
            title: 'Renk ve okunurluk kontrolü',
            body: 'Kodun koyu ve açık rengini markanıza göre seçin. Kontrast okutmayı zorlaştıracak kadar düşükse sihirbaz sizi uyarır.',
          },
          {
            title: 'İndirme ve paylaşma',
            body: 'Kodu yüksek çözünürlüklü PNG ya da A5 PDF olarak alın; açtığı bağlantıyı kopyalayıp mesajla paylaşın, müşterinin göreceği sayfayı panelden açıp deneyin.',
          },
          {
            title: 'Masa kartı, çıkartma ve Wi-Fi',
            body: 'Aynı kodu masa üçgeni, A6 masa kartı, 6 cm çıkartma ya da adisyon kabı kartı olarak A4’e dizip yazdırın. İsterseniz yanına menü QR’ı ve misafirin ağa bağlanacağı Wi-Fi QR’ı eklenir; Wi-Fi puan vermeye bağlı değildir.',
          },
          {
            title: 'Hangi QR çalışıyor?',
            body: 'Her etiketin son 7, 30 ya da 90 gündeki okutma, puan ve puan verme oranı yan yana görünür. Hiç okutulmayan ya da düşük puan getiren nokta ayrıca belirtilir.',
          },
        ],
      },
      steps: {
        title: 'QR kod nasıl oluşturulur?',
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
        title: 'QR kodları bir bakışta',
        items: [
          { value: '3 adım', label: 'Hedef, renk ve önizleme' },
          { value: '8', label: 'Bir koda sabitlenebilen yorum platformu' },
          { value: '4 baskı', label: 'Masa üçgeni, masa kartı, çıkartma, adisyon kartı' },
          { value: 'TR + EN', label: 'Müşterinin gördüğü sayfa' },
        ],
      },
      sectors: {
        title: 'QR kodu nereye koymalı',
        lead: 'Kodun en çok okutulduğu yer sektörden sektöre değişir.',
        items: [
          { slug: 'restaurants', use: 'Masa kartı, adisyon ve hesap fişi; masa etiketiyle.' },
          { slug: 'delivery', use: 'Paketin içine konan kart; Yemeksepeti, Getir veya Uber Eats Trendyol Go’ya sabitlenmiş.' },
          { slug: 'hotels', use: 'Resepsiyon, oda ve kahvaltı salonu; oda etiketiyle.' },
          { slug: 'healthcare', use: 'Kayıt masası ve bekleme alanı.' },
          { slug: 'beauty-salon', use: 'Kasa ve ayna önü.' },
          { slug: 'retail', use: 'Kasa, fiş ve poşet.' },
        ],
      },
      faq: {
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
            q: 'QR kodu Google’a sabitleyebilir miyim?',
            a: 'Evet. Müşteri önce puan verir; eşik ve üzerindeki puanlarda Google yorum sayfanız açılır, altında müşteri önce size yazabilir ve Google bağlantısı aynı ekranda durur. Google için işletmenizi adıyla arayıp seçmeniz yeterlidir; yorum bağlantısı otomatik oluşur. Listede sektörünüze uygun ve bağlantısını eklediğiniz platformlar yer alır; Yelp ve Foursquare yalnız varsayılan platform olarak seçilebilir.',
          },
          {
            q: 'Düşük puan veren müşteri herkese açık yorum yazabilir mi?',
            a: 'Evet. Eşiğinizin altındaki puanlarda müşteri önce size özel geri bildirim yazabilir; seçtiğiniz platformun herkese açık yorum bağlantısı aynı ekranda görünür. Buaze yorum silmez, gizlemez veya değiştirmez.',
          },
          {
            q: 'QR kodum kaç kez okutuldu, görebilir miyim?',
            a: 'Evet. Panelin QR sayfasındaki rapor her etiketin son 7, 30 ya da 90 gündeki okutma ve puan sayısını gösterir; birden çok işletmeniz varsa şube raporu işletmeleri yan yana verir.',
          },
        ],
        more: { href: `${base}/faq`, label: 'Tüm soruları görün' },
      },
      related: {
        title: 'QR kodlarıyla birlikte çalışır',
        items: relatedFeatureLinks(['review-management', 'platform-links', 'qr-generator'], locale),
      },
      ctaTitle: 'İlk QR kodunuzu oluşturun',
    };
  }

  return {
    title: 'Collect reviews with QR codes, per table and platform',
    lead: 'Create a QR code in the panel in three steps: pick the business and table, the colours and the review page the customer is sent to. Download it as PNG or print it as an A5 PDF.',
    secondary: { href: `${base}/how-it-works`, label: 'See the flow step by step' },
    definition: {
      title: 'What is a feedback QR code?',
      paragraphs: [
        'A feedback QR code opens your business’s rating page when a customer scans it with their phone camera. No app is needed; the page opens in the browser in Turkish or English.',
        'The customer gives a rating. At or above the threshold you set (5 stars by default), your chosen platform’s review page opens; below it, the customer can first send you private feedback, and the public review link is shown on the same screen.',
        'A code made in the panel belongs to your business: the table label is saved with the feedback, and the panel’s QR page counts scans label by label. When you change your platform link or threshold, the same code follows the new setting, so there is nothing to reprint.',
      ],
      note: 'You can also make a static QR code without an account; codes from the free QR code generator open a single link and their scans are not tracked.',
    },
    capabilities: {
      title: 'What the QR codes include',
      lead: 'You decide where the code goes and where it sends the customer.',
      items: [
        {
          title: 'Table and room labels',
          body: 'Add a label of up to 20 characters to each code (A1, Terrace-3, Room-204). The label shows in the low-rating e-mail, the CSV file and the report on the QR page, so you know which table it came from.',
        },
        {
          title: 'Default flow or one platform',
          body: 'A code can use your default platform or be pinned to one platform, such as Yemeksepeti for delivery or Booking.com for a hotel. The customer still rates first; at or above your threshold, that platform’s review page opens.',
        },
        {
          title: 'Colours with a readability check',
          body: 'Pick the dark and light colours of the code to match your brand. If the contrast is too low to scan reliably, the wizard warns you.',
        },
        {
          title: 'Download and share',
          body: 'Get the code as a high-resolution PNG or an A5 PDF, copy the link it opens to share it in a message, and open the customer’s page from the panel to try it.',
        },
        {
          title: 'Table cards, stickers and Wi-Fi',
          body: 'Print the same code as a table tent, A6 table cards, 6 cm stickers or check presenter cards laid out on A4. A menu QR and a Wi-Fi QR guests use to join your network can sit next to it; the Wi-Fi is never tied to rating.',
        },
        {
          title: 'Which QR is working?',
          body: 'Scans, ratings and the rating rate of every label over the last 7, 30 or 90 days, side by side. A point that is never scanned or brings low ratings is called out.',
        },
      ],
    },
    steps: {
      title: 'How do you make a QR code?',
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
      title: 'QR codes at a glance',
      items: [
        { value: '3 steps', label: 'Target, colours and preview' },
        { value: '8', label: 'Review platforms a code can be pinned to' },
        { value: '4 prints', label: 'Table tent, table card, sticker, check card' },
        { value: 'TR + EN', label: 'The page the customer sees' },
      ],
    },
    sectors: {
      title: 'Where to put the QR code',
      lead: 'Where a code gets scanned most depends on your industry.',
      items: [
        { slug: 'restaurants', use: 'Table cards, bills and receipts, with a table label.' },
        { slug: 'delivery', use: 'A card in the order bag, pinned to Yemeksepeti, Getir or Uber Eats Trendyol Go.' },
        { slug: 'hotels', use: 'Reception, rooms and the breakfast room, with a room label.' },
        { slug: 'healthcare', use: 'The front desk and the waiting area.' },
        { slug: 'beauty-salon', use: 'The till and by the mirror.' },
        { slug: 'retail', use: 'The till, receipts and bags.' },
      ],
    },
    faq: {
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
          q: 'Can I pin a QR code to Google?',
          a: 'Yes. The customer rates first; at or above your threshold your Google review page opens, and below it they can write to you first while the Google link stays on the same screen. For Google, search for your business by name and pick it; the review link is created automatically. The list shows the platforms that fit your industry and whose links you added; Yelp and Foursquare can only be your default platform.',
        },
        {
          q: 'Can a customer who gives a low rating still post a public review?',
          a: 'Yes. Below your threshold, the customer can first send you private feedback, and your chosen platform’s public review link is shown on the same screen. Buaze does not delete, hide or change reviews.',
        },
        {
          q: 'Can I see how many times my QR code was scanned?',
          a: 'Yes. The report on the panel’s QR page shows the scans and ratings of every label for the last 7, 30 or 90 days; if you have more than one business, the branch report puts them side by side.',
        },
      ],
      more: { href: `${base}/faq`, label: 'See all questions' },
    },
    related: {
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
      planNote={{
        everyPlan: true,
        extra: {
          tr: 'Google dışındaki 9 yorum platformu ayrı bir modüldür; Genel pakete aylık ücretle eklenir.',
          en: 'The 9 review platforms other than Google are a separate module, added to the General plan for a monthly price.',
        },
      }}
      copy={getCopy(locale)}
      schema={SCHEMA[locale]}
      scenes={[{ figure: 'qr-flow' }, { figure: 'qr-report' }]}
    />
  );
}
