import type { Metadata } from 'next';
import Link from 'next/link';
import {
  FEATURE_SECTION_Y,
  FeatureCtaSection,
  FeatureFaqSection,
  FeaturePageShell,
  FeatureSectionHeading,
  type FeatureFaq,
} from '@/components/marketing/FeaturePageLayout';
import { LinkCards, PageHead, PulseSteps, SitePhoto } from '@/components/marketing/ritim/blocks';
import { SECTOR_IMAGE } from '@/components/marketing/ritim/media';
import QRGeneratorForm from '@/components/marketing/QRGeneratorForm';
import { SECTOR_COUNT } from '@/lib/related-solutions';
import { buildSolutionMetadata, solutionPath } from '@/lib/solution-schema';
import { buildPageGraph, howToNode } from '@/lib/seo/page';
import { TRIAL_FACTS } from '@/lib/company-constants';
import type { Locale } from '@/lib/translations';
import { getSectorEntries } from '../_components/sector-directory';

// /solutions/qr-generator — the free static QR tool (CLAUDE.md §24).
// The tool runs in the browser (QRGeneratorForm); this server page adds the
// explanation, print advice, the static-vs-account comparison and the FAQ.
// Static (ISR from the locale layout): reads only `params`.
// JSON-LD: WebPage + BreadcrumbList + HowTo built from the visible steps (each step has
// id="step-N") + FAQPage built from the visible FAQ. No WebApplication node
// (Google reports it invalid without ratings, spec D12).

const SLUG = 'qr-generator';
const SECTOR_LINKS = ['restaurants', 'hotels', 'retail'] as const;

interface Step {
  title: string;
  body: string;
}

interface Copy {
  meta: { title: string; description: string };
  breadcrumb: { solutions: string; current: string };
  h1: string;
  lead: string;
  facts: readonly string[];
  toolLabel: string;
  /** Sign-up card right under the tool: the next step after a download. */
  next: { title: string; body: string; facts: readonly string[]; primary: string; secondary: string };
  how: { title: string; lead: string; steps: readonly Step[] };
  tips: { title: string; lead: string; items: readonly Step[] };
  compare: {
    title: string;
    lead: string;
    staticTitle: string;
    staticItems: readonly string[];
    accountTitle: string;
    accountItems: readonly string[];
    primary: string;
    secondary: string;
  };
  sectors: { title: string; lead: string; all: string };
  faq: { title: string; items: readonly FeatureFaq[] };
  ctaTitle: string;
}

const COPY: Record<Locale, Copy> = {
  tr: {
    meta: {
      title: 'Ücretsiz QR kod (karekod) oluşturucu: PNG ve PDF',
      description:
        'Hesap açmadan ücretsiz QR kod oluşturun: bağlantınızı yapıştırın, 4 kart temasından birini seçin, PNG olarak indirin ya da A5 PDF olarak yazdırın.',
    },
    breadcrumb: { solutions: 'Çözümler', current: 'Ücretsiz QR kod oluşturucu' },
    h1: 'Ücretsiz QR kod oluşturucu',
    lead: 'Bir bağlantıyı QR koda dönüştürün, kartınızı dört temadan biriyle hazırlayın ve hesap açmadan indirin: PNG olarak kaydedin ya da A5 sayfaya PDF olarak yazdırın.',
    facts: ['Hesap gerekmez', 'Süresi dolmaz', 'Tarama verisi tutulmaz'],
    toolLabel: 'QR kod oluşturucu',
    next: {
      title: 'QR kodunuz müşteriyi puan sayfasına götürsün',
      body: 'Bu kod tek bir bağlantıyı açar. Buaze hesabınızdaki QR kod ise müşteriye önce puan sorar: belirlediğiniz eşik ve üzerindeki puanlarda yorum sayfanız açılır, eşiğin altında müşteri önce size yazabilir ve herkese açık bağlantı aynı ekranda görünür. Düşük puanda anında e-posta alırsınız.',
      facts: [...TRIAL_FACTS.tr],
      primary: 'Ücretsiz deneyin',
      secondary: 'Nasıl çalıştığını görün',
    },
    how: {
      title: 'QR kod nasıl oluşturulur',
      lead: 'QR kod (Türkçesiyle karekod), bir bağlantıyı telefon kamerasının okuyabildiği kare bir desene çeviren açık bir standarttır (ISO/IEC 18004). Adres kodun içine yazılır; kod okutulduğunda doğrudan o sayfa açılır. Bu araç kodu tarayıcınızda oluşturur; girdiğiniz bağlantı Buaze sunucularına gönderilmez.',
      steps: [
        {
          title: 'Bağlantınızı yapıştırın',
          body: 'QR kodun açacağı adresi girin: Google yorum bağlantınız, menünüz, rezervasyon sayfanız ya da web siteniz. Başına “https://” yazmazsanız araç kendisi ekler.',
        },
        {
          title: 'Kartı düzenleyin',
          body: 'İsterseniz işletmenizin adını ve QR kodun üstünde görünecek kısa bir başlık yazın; örneğin “Deneyiminizi paylaşın” ya da “Menümüz burada”.',
        },
        {
          title: 'Temayı seçin',
          body: 'Beyaz, lime, koyu veya minimal temalardan masanıza, tezgâhınıza ya da vitrininize uyanı seçin. Kodun kendisi her temada beyaz bir kutu içinde siyah basılır.',
        },
        {
          title: 'İndirin ya da yazdırın',
          body: 'Kartı PNG olarak indirin ya da A5 sayfaya PDF olarak yazdırın. Kodu kendi tasarımınızda kullanmak isterseniz yalnızca QR kodunu PNG olarak alabilirsiniz.',
        },
      ],
    },
    tips: {
      title: 'QR kodu basarken dikkat edilecekler',
      lead: 'Kodun her telefonda sorunsuz okunması için birkaç basit kural yeterlidir.',
      items: [
        {
          title: 'Boyutu mesafeye göre seçin',
          body: 'Masa kartı gibi yakından okutulan yerlerde kodun kenarı en az 2–3 cm olsun. Uzaktan okutulacak afişlerde kodu okutma mesafesinin yaklaşık onda biri kadar büyük basın; 2 metreden okutulacak bir afiş için yaklaşık 20 cm.',
        },
        {
          title: 'Kontrastı koruyun',
          body: 'Koyu desen açık zemin üzerinde en iyi sonucu verir. Bu araç kodu her temada beyaz kutu içinde siyah basar; kodu kendi tasarımınıza eklerken de bu kontrastı koruyun.',
        },
        {
          title: 'Kenar boşluğunu kırpmayın',
          body: 'Kodun çevresindeki beyaz boşluk okunmasını kolaylaştırır. Kodu tasarımınıza yerleştirirken bu boşluğu silmeyin, kodun üzerine yazı ya da logo koymayın.',
        },
        {
          title: 'Basmadan önce deneyin',
          body: 'Kodu en az iki farklı telefonla okutup doğru sayfanın açıldığını kontrol edin. Bağlantı uzadıkça desen sıklaşır; mümkünse kısa ve kalıcı bir adres kullanın.',
        },
      ],
    },
    compare: {
      title: 'Statik QR kod ile Buaze QR kodu arasındaki fark',
      lead: 'Bu sayfadaki araç statik kod üretir. Buaze hesabınızdaki QR kodlar ise müşteriyi önce sizin puan sayfanıza götürür.',
      staticTitle: 'Bu sayfadaki statik QR kod',
      staticItems: [
        'Hedef adres kodun içine yazılır; değiştirmek için yeni kod basmanız gerekir.',
        'Hesap gerektirmez, tarama verisi tutmaz ve süresi dolmaz.',
        'Menü, web sitesi ya da tek bir yorum bağlantısı için yeterlidir.',
      ],
      accountTitle: 'Buaze hesabınızdaki QR kod',
      accountItems: [
        'Müşteri QR kodu okutur ve puan verir. Belirlediğiniz eşik ve üzerindeki puanlarda (varsayılan 5 yıldız) seçtiğiniz platformun yorum sayfası açılır.',
        'Eşiğin altındaki puanlarda müşteri önce size özel geri bildirim yazabilir; herkese açık yorum bağlantısı aynı ekranda görünür.',
        'Kod Buaze sayfanızı açtığı için varsayılan platformu ya da eşiği panelden değiştirdiğinizde yeniden basmanız gerekmez.',
        '1–3 yıldızlık her geri bildirimde anında e-posta alırsınız; her koda masa veya oda etiketi ekleyebilirsiniz.',
      ],
      primary: 'Ücretsiz deneyin',
      secondary: 'Panelde QR kodları',
    },
    sectors: {
      title: 'QR kodu sektörünüze göre kullanın',
      lead: 'Sektör sayfalarında QR kodun nereye konacağını, hangi yorum platformlarının öne çıktığını ve müşterilere neler sorulabileceğini anlatıyoruz.',
      all: `${SECTOR_COUNT} sektörün hepsi`,
    },
    faq: {
      title: 'QR kod oluşturma hakkında sorular',
      items: [
        {
          q: 'QR kod oluşturmak ücretsiz mi?',
          a: 'Evet. Bu araçla oluşturduğunuz kodlar ücretsizdir; hesap açmanız gerekmez ve oluşturabileceğiniz kod sayısında sınır yoktur.',
        },
        {
          q: 'Karekod ile QR kod aynı şey mi?',
          a: 'Evet. Karekod, QR kodun Türkçe karşılığıdır; ikisi de ISO/IEC 18004 standardındaki aynı iki boyutlu barkodu anlatır.',
        },
        {
          q: 'Google yorum bağlantımı nereden bulurum?',
          a: 'Google İşletme Profiliniz, müşterilerden yorum istemek için paylaşabileceğiniz bir bağlantı sunar; o bağlantıyı buraya yapıştırabilirsiniz. Buaze hesabında ise işletmenizi adıyla aratıp seçmeniz yeterlidir; Google yorum bağlantınızı Buaze hazırlar.',
        },
        {
          q: 'Oluşturduğum QR kodun süresi dolar mı?',
          a: 'Hayır. Statik kodda adres kodun içine yazılıdır ve arada bir hizmet yoktur. Bağlantı yayında kaldığı sürece kod çalışır; sayfa kaldırılırsa kod da o sayfayı açamaz.',
        },
        {
          q: 'QR kodu bastıktan sonra hedef adresi değiştirebilir miyim?',
          a: 'Statik kodda hayır; yeni adres için yeni kod oluşturmanız gerekir. Buaze hesabınızdaki QR kodlar Buaze sayfanızı açtığından varsayılan yorum platformunuzu panelden değiştirebilir, kodu yeniden basmadan kullanmaya devam edebilirsiniz.',
        },
        {
          // 1.000 px = QR_PX in src/components/marketing/QRGeneratorForm.tsx.
          q: 'QR kodu hangi boyutta basmalıyım?',
          a: 'Masa kartlarında kodun kenarı en az 2–3 cm olsun; uzaktan okutulacak afişlerde okutma mesafesinin yaklaşık onda biri kadar büyük basın. Bu araçtaki QR kod PNG dosyası 1.000 piksel genişliğindedir; masa kartı ve A5 baskı için yeterlidir, büyük afişlerde baskıdan önce bir deneme yapın.',
        },
        {
          q: 'QR kodumu kaç kişinin okuttuğunu görebilir miyim?',
          a: 'Bu araçla hayır; statik kod tarama verisi tutmaz ve bağlantınız Buaze’ye gönderilmez. Buaze hesabınızdaki QR kodlarla müşterilerin verdiği puanları ve geri bildirimleri panelde görürsünüz.',
        },
      ],
    },
    ctaTitle: 'QR kodla geri bildirim toplamaya başlayın',
  },
  en: {
    meta: {
      title: 'Free QR code generator with PNG and PDF download',
      description:
        'Create a free QR code without an account: paste your link, choose one of 4 card themes, then download it as a PNG file or print it as an A5 PDF.',
    },
    breadcrumb: { solutions: 'Solutions', current: 'Free QR code generator' },
    h1: 'Free QR code generator',
    lead: 'Turn a link into a QR code, style your card with one of four themes and download it without an account: save it as a PNG or print it on an A5 page as a PDF.',
    facts: ['No account needed', 'Never expires', 'No scan tracking'],
    toolLabel: 'QR code generator',
    next: {
      title: 'Let your QR code take customers to a rating page',
      body: 'This code opens one link. A QR code in your Buaze account asks for a rating first: at or above the threshold you set, your review page opens; below it, the customer can write to you first and the public review link stays on the same screen. You get an instant e-mail for low ratings.',
      facts: [...TRIAL_FACTS.en],
      primary: 'Start free trial',
      secondary: 'See how it works',
    },
    how: {
      title: 'How to create a QR code',
      lead: 'A QR code is an open standard (ISO/IEC 18004) that turns a link into a square pattern a phone camera can read. The address is written into the code itself, so scanning it opens that page directly. This tool creates the code in your browser; the link you enter is not sent to Buaze’s servers.',
      steps: [
        {
          title: 'Paste your link',
          body: 'Enter the address the QR code should open: your Google review link, menu, booking page or website. If you leave out “https://”, the tool adds it.',
        },
        {
          title: 'Edit the card',
          body: 'Optionally add your business name and a short headline above the QR code, such as “Share your experience” or “See our menu”.',
        },
        {
          title: 'Pick a theme',
          body: 'Choose white, lime, dark or minimal to suit your table, counter or window. In every theme the code itself is printed in black inside a white box.',
        },
        {
          title: 'Download or print',
          body: 'Download the card as a PNG or print it on an A5 page as a PDF. To use the code in your own design, download just the QR code as a PNG.',
        },
      ],
    },
    tips: {
      title: 'What to check before you print a QR code',
      lead: 'A few simple rules make sure the code scans on every phone.',
      items: [
        {
          title: 'Size it for the distance',
          body: 'Where people scan up close, such as a table card, make each side at least 2–3 cm. For posters scanned from further away, print the code at about a tenth of the scanning distance: about 20 cm for a poster scanned from 2 metres.',
        },
        {
          title: 'Keep the contrast',
          body: 'A dark pattern on a light background works best. This tool prints the code in black inside a white box in every theme; keep that contrast when you place the code in your own design.',
        },
        {
          title: 'Don’t crop the margin',
          body: 'The white margin around the code helps phones read it. Keep it when you place the code in your design, and don’t put text or a logo over the code.',
        },
        {
          title: 'Test before printing',
          body: 'Scan the code with at least two different phones and check that the right page opens. Longer links make a denser pattern, so use a short, permanent address where you can.',
        },
      ],
    },
    compare: {
      title: 'A static QR code compared with a Buaze QR code',
      lead: 'The tool on this page makes static codes. The QR codes in your Buaze account first take the customer to your own rating page.',
      staticTitle: 'The static QR code on this page',
      staticItems: [
        'The destination is written into the code; to change it, you print a new code.',
        'No account, no scan tracking, and it never expires.',
        'Enough for a menu, a website or a single review link.',
      ],
      accountTitle: 'A QR code in your Buaze account',
      accountItems: [
        'The customer scans the QR code and gives a rating. At or above the threshold you set (5 stars by default), your chosen platform’s review page opens.',
        'Below it, the customer can first send you private feedback; the public review link is shown on the same screen.',
        'The code opens your Buaze page, so you can change the default platform or the threshold in the panel without reprinting.',
        'Every 1–3★ piece of feedback sends you an instant e-mail, and you can add a table or room label to each code.',
      ],
      primary: 'Start free trial',
      secondary: 'QR codes in the panel',
    },
    sectors: {
      title: 'Use QR codes the way your industry does',
      lead: 'The industry pages cover where the QR code goes, which review platforms matter most and what you can ask your customers.',
      all: `All ${SECTOR_COUNT} industries`,
    },
    faq: {
      title: 'Questions about creating QR codes',
      items: [
        {
          q: 'Is it free to create a QR code?',
          a: 'Yes. The codes you create with this tool are free; you don’t need an account, and there is no limit on how many codes you create.',
        },
        {
          q: 'Are a QR code and a “karekod” the same thing?',
          a: 'Yes. Karekod is the Turkish word for QR code; both describe the same two-dimensional barcode defined in the ISO/IEC 18004 standard.',
        },
        {
          q: 'Where do I find my Google review link?',
          a: 'Your Google Business Profile offers a link you can share to ask customers for reviews; paste that link here. In a Buaze account, you just search for your business by name and select it, and Buaze builds your Google review link.',
        },
        {
          q: 'Does the QR code I create expire?',
          a: 'No. In a static code the address is written into the code and no service sits in between. The code works as long as the link stays online; if the page is removed, the code can no longer open it.',
        },
        {
          q: 'Can I change the destination after printing the QR code?',
          a: 'Not with a static code; for a new address you need a new code. The QR codes in your Buaze account open your Buaze page, so you can change your default review platform in the panel and keep using the same printed code.',
        },
        {
          // 1,000 px = QR_PX in src/components/marketing/QRGeneratorForm.tsx.
          q: 'What size should I print the QR code at?',
          a: 'On table cards, make each side at least 2–3 cm; for posters scanned from further away, print it at about a tenth of the scanning distance. The QR code PNG from this tool is 1,000 pixels wide, which is enough for table cards and A5 prints; test a print before ordering large posters.',
        },
        {
          q: 'Can I see how many people scanned my QR code?',
          a: 'Not with this tool: a static code keeps no scan data, and your link is not sent to Buaze. With the QR codes in your Buaze account, you see the ratings and feedback customers leave in the panel.',
        },
      ],
    },
    ctaTitle: 'Start collecting feedback with QR codes',
  },
};

function resolveLocale(raw: string): Locale {
  return raw === 'en' ? 'en' : 'tr';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  return buildSolutionMetadata({ locale, slug: SLUG, ...COPY[locale].meta });
}

export default async function QRGeneratorPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  const copy = COPY[locale];
  const base = `/${locale}`;
  const jsonLd = buildPageGraph({
    locale,
    path: solutionPath(SLUG),
    name: copy.h1,
    description: copy.meta.description,
    photo: 'qr-seti',
    crumbs: [{ name: copy.breadcrumb.solutions, path: '/solutions' }, { name: copy.breadcrumb.current }],
    faqs: copy.faq.items,
    nodes: [howToNode(locale, solutionPath(SLUG), { name: copy.how.title, description: copy.how.lead, steps: copy.how.steps })],
  });

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      <PageHead
        locale={locale}
        crumbs={[{ label: copy.breadcrumb.solutions, href: `${base}/solutions` }, { label: copy.breadcrumb.current }]}
        title={copy.h1}
        lead={copy.lead}
        facts={copy.facts}
        titleId="qr-tool-title"
      />

      {/* The tool, then the sign-up panel for after the download */}
      <section aria-label={copy.toolLabel} className="pb-[56px] lg:pb-[88px]">
        <div className="rt-container">
          <QRGeneratorForm locale={locale} />

          <aside aria-labelledby="qr-next-title" className="rt-cta-panel mt-16 lg:mt-24">
            <div className="rt-cta-panel__left">
              <h2 id="qr-next-title" className="rt-t-h2">
                {copy.next.title}
              </h2>
              <p className="rt-t-body-lg" style={{ color: 'rgba(255,255,255,.82)' }}>
                {copy.next.body}
              </p>
            </div>
            <div className="rt-cta-panel__right">
              <ul className="rt-checklist rt-checklist--white">
                {copy.next.facts.map((fact) => (
                  <li key={fact}>{fact}</li>
                ))}
              </ul>
              <div className="rt-btn-group">
                <Link href={`${base}/auth/register`} rel="nofollow" prefetch={false} className="rt-btn rt-btn--primary">
                  {copy.next.primary}
                </Link>
                <Link href={`${base}/how-it-works`} prefetch={false} className="rt-btn rt-btn--ghost-white">
                  {copy.next.secondary}
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* How to create a QR code (steps feed the HowTo JSON-LD) */}
      <section aria-labelledby="qr-how-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-panel">
            <FeatureSectionHeading id="qr-how-title" title={copy.how.title} lead={copy.how.lead} />
            <div className="mt-12 lg:mt-16">
              <PulseSteps items={copy.how.steps} idPrefix="step" />
            </div>
          </div>
        </div>
      </section>

      {/* Print advice */}
      <section aria-labelledby="qr-tips-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container rt-duo rt-duo--flip">
          <div className="rt-duo__text">
            <h2 id="qr-tips-title" className="rt-t-h2">
              {copy.tips.title}
            </h2>
            <p className="rt-t-lead">{copy.tips.lead}</p>
            <ul className="rt-rows rt-rows--stack w-full">
              {copy.tips.items.map((tip) => (
                <li key={tip.title}>
                  <h3>{tip.title}</h3>
                  <p>{tip.body}</p>
                </li>
              ))}
            </ul>
          </div>
          <figure className="rt-photo self-stretch" style={{ minHeight: 420 }}>
            <SitePhoto name="qr-seti" locale={locale} sizes="(max-width: 1023px) 92vw, 700px" />
          </figure>
        </div>
      </section>

      {/* Static code vs a Buaze account code */}
      <section aria-labelledby="qr-compare-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <FeatureSectionHeading id="qr-compare-title" title={copy.compare.title} lead={copy.compare.lead} />
          <div className="rt-vs mt-12 lg:mt-16">
            <div>
              <h3 className="rt-t-h3">{copy.compare.staticTitle}</h3>
              <ul className="rt-lines">
                {copy.compare.staticItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div data-on="true">
              <h3 className="rt-t-h3">{copy.compare.accountTitle}</h3>
              <ul className="rt-lines">
                {copy.compare.accountItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="rt-btn-group mt-6">
                <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--solid">
                  {copy.compare.primary}
                </Link>
                <Link href={`${base}/features/qr-codes`} className="rt-btn rt-btn--outline">
                  {copy.compare.secondary}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Industry pages */}
      <section aria-labelledby="qr-sectors-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-section-head">
            <FeatureSectionHeading id="qr-sectors-title" title={copy.sectors.title} lead={copy.sectors.lead} />
            <Link href={`${base}/solutions`} className="rt-btn rt-btn--outline">
              {copy.sectors.all}
            </Link>
          </div>
          <LinkCards
            locale={locale}
            items={getSectorEntries(SECTOR_LINKS).map((entry) => ({
              href: `${base}/solutions/${entry.slug}`,
              title: entry.name[locale],
              text: entry.where?.[locale],
              photo: SECTOR_IMAGE[entry.slug],
            }))}
          />
        </div>
      </section>

      <FeatureFaqSection locale={locale} title={copy.faq.title} items={copy.faq.items} />

      <div className="h-10 lg:h-16" />
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
