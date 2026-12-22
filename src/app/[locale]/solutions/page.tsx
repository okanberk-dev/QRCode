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
import { LinkCards, PhotoHero, PulseSteps, SitePhoto } from '@/components/marketing/ritim/blocks';
import { SECTOR_IMAGE } from '@/components/marketing/ritim/media';
import { TRIAL_FACTS } from '@/lib/company-constants';
import { SECTOR_COUNT } from '@/lib/related-solutions';
import { SECTOR_PLATFORMS } from '@/lib/sector-platforms';
import { buildPageGraph, buildPageMetadata, itemListNode, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';
import { getSectorDirectoryFlat, joinNames, platformNamesForSector, platformSummary } from './_components/sector-directory';

// /solutions — the directory of every sector page. The cards and
// the page count come from RELATED_SOLUTIONS_LIST (via sector-directory), so a
// new sector page shows up here and in the count without editing this file.
// Static (ISR from the locale layout): reads only `params`.
// JSON-LD: CollectionPage + BreadcrumbList + ItemList of the sector pages +
// FAQPage built from the visible FAQ.

const PATH = '/solutions';

/** Platform facts quoted in the copy, read from the panel's own whitelist. */
const FOOD_PLATFORM_COUNT = SECTOR_PLATFORMS.food.length;
const OTHER_PLATFORM_NAMES = platformNamesForSector('other');

interface ChangeItem {
  title: string;
  body: string;
}

interface HubCopy {
  meta: { title: string; description: string };
  breadcrumb: string;
  h1: string;
  lead: string;
  primary: string;
  secondary: string;
  flow: { title: string; steps: ReadonlyArray<{ title: string; body: string }>; footnote: string };
  directory: {
    title: string;
    lead: string;
    where: string;
    platforms: string;
    listName: string;
  };
  changes: { title: string; lead: string; items: readonly ChangeItem[] };
  tool: { title: string; lead: string; cta: string };
  faq: { title: string; items: readonly FeatureFaq[]; more: string };
  ctaTitle: string;
}

function getCopy(locale: Locale): HubCopy {
  if (locale === 'tr') {
    return {
      meta: {
        title: 'Sektörlere göre QR geri bildirim çözümleri',
        description: `Restoran, otel, klinik, kuaför ve mağaza dahil ${SECTOR_COUNT} sektör için QR ile müşteri geri bildirimi ve Google yorumları. 14 gün ücretsiz deneyin.`,
      },
      breadcrumb: 'Çözümler',
      h1: 'Sektörlere göre QR ile müşteri geri bildirimi ve Google yorumları',
      lead: `Restorandan mağazaya ${SECTOR_COUNT} sektör için ayrı sayfa hazırladık. Her sayfada QR kodu nereye koyacağınızı, panelin o sektörde hangi yorum platformlarını gösterdiğini ve müşterilerinize neler sorabileceğinizi bulursunuz.`,
      primary: 'Ücretsiz deneyin',
      secondary: 'Sektörünüzü seçin',
      flow: {
        title: 'Her sektörde aynı akış',
        steps: [
          {
            title: 'Müşteri QR kodu okutur',
            body: 'Masadaki, odadaki ya da kasadaki QR kodu okutur ve 1–5 yıldız verir.',
          },
          {
            title: 'Eşik ve üzerindeki puanlar',
            body: 'Eşiği 4 ya da 5 yıldız olarak siz belirlersiniz; varsayılan 5 yıldızdır. Bu puanlarda seçtiğiniz platformun yorum sayfası açılır.',
          },
          {
            title: 'Eşiğin altındaki puanlar',
            body: 'Müşteri önce size özel geri bildirim yazabilir; herkese açık yorum bağlantısı aynı ekranda görünür.',
          },
        ],
        footnote: '1–3 yıldızlık her geri bildirimde size anında e-posta, bildirimi açtıysanız telefon bildirimi gelir.',
      },
      directory: {
        title: 'Sektörünüzü seçin',
        lead: 'Her sayfada QR yerleşimi, panelin o sektörde gösterdiği yorum platformları, örnek anket soruları, hazır şablonlar ve sık sorulan sorular yer alır.',
        where: 'QR yeri',
        platforms: 'Platformlar',
        listName: 'Buaze sektör sayfaları',
      },
      changes: {
        title: 'Akış aynı kalır, ayrıntılar sektörünüze göre değişir',
        lead: 'Puan akışı, düşük puan uyarıları, Pulse AI yanıt taslakları ve analitik her sektörde aynıdır. Sektör sayfalarında anlatılan farklar şunlardır:',
        items: [
          {
            title: 'QR kodun yeri ve etiketi',
            body: 'Restoranda masa, otelde oda, salonda koltuk: her QR koda kısa bir etiket verirsiniz (ör. A12, 204). Etikette boşluk ve Türkçe karakter kullanılmaz. Etiket düşük puan e-postasında ve geri bildirim CSV dosyasında görünür.',
          },
          {
            title: 'Panelin gösterdiği yorum platformları',
            body: `Kurulumda seçtiğiniz sektör, panelde hangi platformların görüneceğini belirler: restoranlarda ${FOOD_PLATFORM_COUNT} platform, mağazalarda Google ve Yandex. Buaze bu platformlardaki yorumları gelen kutunuza aktarmaz; müşteriyi seçtiğiniz yorum sayfasına gönderir.`,
          },
          {
            title: 'Önerilen anket ve denetim şablonları',
            body: 'Restoran, otel, klinik, güzellik salonu ve mağazalar için ayrı anket şablonları vardır. Denetim Merkezi de yeni denetim oluştururken önce işletmenizin sektörüne uygun şablonları önerir.',
          },
          {
            title: 'Kliniklerde hasta dili',
            body: 'Sektör olarak “Klinik & Sağlık”ı seçerseniz panel geri bildirimleri “Hasta geri bildirimleri”, müşteri listesini “Hastalar” olarak adlandırır ve QR Menü bölümünü gizler.',
          },
        ],
      },
      tool: {
        title: 'Ücretsiz QR kod oluşturucu',
        lead: 'Bir bağlantıyı hesap açmadan QR koda dönüştürün: 4 kart temasından birini seçin, PNG olarak indirin ya da A5 sayfaya PDF olarak yazdırın. Bu kodlar statiktir; puan akışı ve uyarılar için Buaze hesabınızdaki QR kodları kullanılır.',
        cta: 'QR kod oluşturucuyu açın',
      },
      faq: {
        title: 'Sektör sayfaları hakkında sorular',
        more: 'Tüm soruları görün',
        items: [
          {
            q: 'Sektörüm listede yok, Buaze’yi kullanabilir miyim?',
            a: `Evet. Kurulumda “Diğer” sektörünü seçebilirsiniz; panel bu durumda ${joinNames(OTHER_PLATFORM_NAMES, 'tr')} bağlantılarını gösterir. Puan akışı, uyarılar ve analitik her sektörde aynı çalışır.`,
          },
          {
            q: 'Sektörümü sonradan değiştirebilir miyim?',
            a: 'Evet. İşletme ayarlarından sektörü değiştirdiğinizde panelin gösterdiği yorum platformları ve önerilen şablonlar da değişir. Daha önce kaydettiğiniz platform bağlantıları silinmez.',
          },
          {
            q: 'Farklı sektörlerde birden çok işletmem var, ne olur?',
            a: 'Her işletmenin kendi sektörü vardır. Panelde işletmeler arasında geçtiğinizde platform listesi ve önerilen şablonlar o işletmeye göre değişir; hepsini aynı hesaptan yönetirsiniz.',
          },
          {
            q: 'Buaze diğer platformlardaki yorumları panele getirir mi?',
            a: 'Hayır. Buaze Yemeksepeti, Tripadvisor veya Booking.com gibi platformlardan yorum çekmez; bu platformların yorum bağlantılarını yönetir ve müşteriyi seçtiğiniz yorum sayfasına gönderir. Panelde QR akışından gelen geri bildirimleri ve Google profilinizin özetini (puan, yorum sayısı ve Google’ın gösterdiği en fazla 5 yorum) görürsünüz.',
          },
        ],
      },
      ctaTitle: 'Sektörünüz için geri bildirim toplamaya başlayın',
    };
  }
  return {
    meta: {
      title: 'QR feedback and review solutions by industry',
      description: `QR customer feedback and Google reviews for ${SECTOR_COUNT} industries, from restaurants and hotels to clinics, salons and stores. Try it free for 14 days.`,
    },
      breadcrumb: 'Solutions',
    h1: 'QR customer feedback and Google reviews by industry',
    lead: `From restaurants to stores, we have a separate page for each of ${SECTOR_COUNT} industries. Each one covers where to put the QR code, which review platforms the panel shows for that industry and what you can ask your customers.`,
    primary: 'Start free trial',
    secondary: 'Choose your industry',
    flow: {
      title: 'The same flow in every industry',
      steps: [
        {
          title: 'The customer scans the QR code',
          body: 'They scan the code on the table, in the room or at the till and give 1–5 stars.',
        },
        {
          title: 'Ratings at or above your threshold',
          body: 'You set the threshold at 4 or 5 stars; the default is 5. At these ratings, your chosen platform’s review page opens.',
        },
        {
          title: 'Ratings below your threshold',
          body: 'The customer can first send you private feedback; the public review link is shown on the same screen.',
        },
      ],
      footnote: 'Every 1–3★ piece of feedback sends you an instant e-mail and, if turned on, a phone notification.',
    },
    directory: {
      title: 'Choose your industry',
      lead: 'Each page covers QR placement, the review platforms the panel shows for that industry, sample survey questions, ready-made templates and common questions.',
      where: 'QR placement',
      platforms: 'Platforms',
      listName: 'Buaze industry pages',
    },
    changes: {
      title: 'The flow stays the same; the details follow your industry',
      lead: 'The rating flow, low-rating alerts, Pulse AI reply drafts and analytics work the same in every industry. These are the differences the industry pages cover:',
      items: [
        {
          title: 'Where the QR code goes and its label',
          body: 'A table in a restaurant, a room in a hotel, a chair in a salon: you give each QR code a short label (for example A12 or 204). Labels can’t contain spaces or accented letters. The label shows in the low-rating e-mail and in the feedback CSV file.',
        },
        {
          title: 'The review platforms the panel shows',
          body: `The industry you pick at setup decides which platforms the panel shows: ${FOOD_PLATFORM_COUNT} for restaurants, Google and Yandex for stores. Buaze doesn’t bring these platforms’ reviews into your inbox; it sends the customer to the review page you choose.`,
        },
        {
          title: 'Suggested survey and audit templates',
          body: 'Restaurants, hotels, clinics, beauty salons and stores each have their own survey template. When you create a new audit, the Audit Center also suggests templates for your industry first.',
        },
        {
          title: 'Patient wording for clinics',
          body: 'If you pick “Clinic & Health” as your industry, the panel calls feedback “Patient feedback” and the customer list “Patients”, and hides the QR Menu section.',
        },
      ],
    },
    tool: {
      title: 'Free QR code generator',
      lead: 'Turn a link into a QR code without an account: pick one of 4 card themes, then download a PNG or print it on an A5 page as a PDF. These codes are static; the rating flow and alerts use the QR codes in your Buaze account.',
      cta: 'Open the QR code generator',
    },
    faq: {
      title: 'Questions about the industry pages',
      more: 'See all questions',
      items: [
        {
          q: 'My industry isn’t listed. Can I still use Buaze?',
          a: `Yes. Pick “Other” at setup; the panel then shows ${joinNames(OTHER_PLATFORM_NAMES, 'en')} links. The rating flow, alerts and analytics work the same in every industry.`,
        },
        {
          q: 'Can I change my industry later?',
          a: 'Yes. When you change the industry in your business settings, the review platforms the panel shows and the suggested templates change too. Platform links you saved before are not deleted.',
        },
        {
          q: 'I have businesses in different industries. What happens?',
          a: 'Each business has its own industry. When you switch between businesses in the panel, the platform list and suggested templates follow that business; you manage them all from the same account.',
        },
        {
          q: 'Does Buaze bring reviews from other platforms into the panel?',
          a: 'No. Buaze doesn’t import reviews from platforms such as Yemeksepeti, Tripadvisor or Booking.com; it manages their review links and sends the customer to the review page you choose. In the panel you see the feedback from your QR flow and a summary of your Google profile (rating, review count and up to 5 reviews Google returns).',
        },
      ],
    },
    ctaTitle: 'Start collecting feedback for your industry',
  };
}

function resolveLocale(raw: string): Locale {
  return raw === 'en' ? 'en' : 'tr';
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = resolveLocale((await params).locale);
  return buildPageMetadata({ locale, path: PATH, ...getCopy(locale).meta });
}

export default async function SolutionsHubPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  const copy = getCopy(locale);
  const base = `/${locale}`;
  const entries = getSectorDirectoryFlat();
  const directoryId = locale === 'tr' ? 'sektorler' : 'industries';

  const jsonLd = buildPageGraph({
    locale,
    path: PATH,
    type: 'CollectionPage',
    name: copy.h1,
    description: copy.meta.description,
    photo: 'adisyon-kabi',
    crumbs: [{ name: copy.breadcrumb }],
    faqs: copy.faq.items,
    mainEntityId: `${pageUrl(locale, PATH)}#list`,
    nodes: [
      itemListNode(
        locale,
        PATH,
        copy.directory.listName,
        entries.map((entry) => ({ name: entry.name[locale], path: `/solutions/${entry.slug}` })),
      ),
    ],
  });

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      <PhotoHero locale={locale} crumbs={[{ label: copy.breadcrumb }]} title={copy.h1} lead={copy.lead} photo="adisyon-kabi" titleId="solutions-title">
        <div className="rt-btn-group">
          <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
            {copy.primary}
          </Link>
          <a href={`#${directoryId}`} className="rt-btn rt-btn--outline">
            {copy.secondary}
          </a>
        </div>
        <p className="rt-t-sm rt-t-muted">{TRIAL_FACTS[locale].join(' · ')}</p>
      </PhotoHero>

      {/* Every sector page (RELATED_SOLUTIONS_LIST) */}
      <section id={directoryId} aria-labelledby="solutions-directory-title" className="py-[72px] lg:py-[112px]">
        <div className="rt-container">
          <FeatureSectionHeading id="solutions-directory-title" title={copy.directory.title} lead={copy.directory.lead} />
          <LinkCards
            locale={locale}
            stack
            className="mt-12 lg:mt-16"
            items={entries.map((entry) => ({
              href: `${base}/solutions/${entry.slug}`,
              title: entry.name[locale],
              photo: SECTOR_IMAGE[entry.slug],
              text: (
                <>
                  {entry.where ? (
                    <p>
                      {copy.directory.where}: {entry.where[locale]}
                    </p>
                  ) : null}
                  {entry.platforms.length > 0 ? (
                    <p>
                      {copy.directory.platforms}: {platformSummary(entry.platforms)}
                    </p>
                  ) : null}
                </>
              ),
            }))}
          />
        </div>
      </section>

      {/* The flow every sector shares */}
      <section aria-labelledby="solutions-flow-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-panel">
            <FeatureSectionHeading id="solutions-flow-title" title={copy.flow.title} />
            <div className="mt-12 lg:mt-16">
              <PulseSteps items={copy.flow.steps} />
            </div>
            <p className="rt-t-muted mt-10 max-w-[760px]">{copy.flow.footnote}</p>
          </div>
        </div>
      </section>

      {/* What changes by sector */}
      <section aria-labelledby="solutions-changes-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <FeatureSectionHeading id="solutions-changes-title" title={copy.changes.title} lead={copy.changes.lead} />
          <ul className="rt-ruled rt-ruled--2 mt-12 lg:mt-16">
            {copy.changes.items.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Free QR generator */}
      <section aria-labelledby="solutions-tool-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <div className="rt-banner">
            <div className="rt-banner__text">
              <h2 id="solutions-tool-title" className="rt-t-h2">
                {copy.tool.title}
              </h2>
              <p className="rt-t-body-lg rt-t-muted">{copy.tool.lead}</p>
              <Link href={`${base}/solutions/qr-generator`} className="rt-btn rt-btn--solid">
                {copy.tool.cta}
              </Link>
            </div>
            <div className="rt-banner__img">
              <SitePhoto name="qr-seti" locale={locale} sizes="(max-width: 1023px) 100vw, 628px" />
            </div>
          </div>
        </div>
      </section>

      <FeatureFaqSection locale={locale} title={copy.faq.title} items={copy.faq.items} more={{ href: `${base}/faq`, label: copy.faq.more }} />

      <div className="h-10 lg:h-16" />
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
