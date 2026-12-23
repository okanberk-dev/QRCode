import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  FEATURE_SECTION_Y,
  FeatureCtaSection,
  FeatureFaqSection,
  FeaturePageShell,
  FeatureSectionHeading,
  type FeatureFaq,
} from '@/components/marketing/FeaturePageLayout';
import { LinkCards, PhotoHero } from '@/components/marketing/ritim/blocks';
import { trialFactsLine } from '@/lib/company-constants';
import {
  buildFeatureHubJsonLd,
  buildFeatureMetadata,
  isFeatureLocale,
  type FeatureLocale,
} from '@/lib/seo/feature-schema';
import { FEATURE_CATALOG, type FeatureCatalogEntry } from './_components/feature-catalog';

// /features — the index of every product surface. Each card carries two or
// three sentences that are true today (copy lives in feature-catalog.ts, so
// a surface is described the same way here and in "related features").
// JSON-LD: ItemList with URLs + BreadcrumbList; no HowTo (spec D12).

const META = {
  tr: {
    title: 'Özellikler: QR geri bildirim, Pulse AI ve analitik',
    description:
      'QR geri bildirim gelen kutusu, Pulse AI taslakları, analitik, QR Menü, sadakat kartı, anketler ve mesai takibi; 10 yorum platformunun bağlantısı tek panelde.',
  },
  en: {
    title: 'Features: QR feedback, Pulse AI and analytics',
    description:
      'A QR feedback inbox, Pulse AI reply drafts, analytics, QR Menu, loyalty card, surveys and staff hours, with links to 10 review platforms in one panel.',
  },
} as const;

interface HubCopy {
  title: string;
  lead: string;
  secondary: { href: string; label: string };
  listName: string;
  breadcrumb: string;
  primary: string;
  feedback: { title: string; lead: string };
  tools: { title: string; lead: string };
  freeBadge: string;
  faq: { title: string; items: readonly FeatureFaq[]; more: { href: string; label: string } };
  ctaTitle: string;
}

function getCopy(locale: FeatureLocale): HubCopy {
  const base = `/${locale}`;
  if (locale === 'tr') {
    return {
      breadcrumb: 'Özellikler',
      primary: 'Ücretsiz deneyin',
      title: 'QR geri bildirim ve yorum yönetimi özellikleri',
      lead: 'QR kodla gelen geri bildirimleri toplayın, yanıtlayın ve ölçün; menünüzü, anketlerinizi ve ekibinizin mesaisini de aynı panelden yönetin.',
      secondary: { href: `${base}/how-it-works`, label: 'Nasıl çalıştığını görün' },
      listName: 'Buaze özellikleri',
      feedback: {
        title: 'Geri bildirimi toplayın, yanıtlayın ve ölçün',
        lead: 'Müşteri QR kodunuzu okutup puan verir. Her müşteri herkese açık yorum bağlantısını görür; belirlediğiniz eşiğin altındaki puanlarda önce size yazabilir.',
      },
      tools: {
        title: 'Menü, sadakat, anket ve ekip araçları',
        lead: 'QR Menü, Sadakat kartı, Anketler, Mesai takibi ve Denetim Merkezi aynı hesapta çalışır; ücretsiz QR kod oluşturucu ile Google profil analizini ise hesap açmadan kullanabilirsiniz.',
      },
      freeBadge: 'Hesap açmadan kullanılır',
      faq: {
        title: 'Özellikler hakkında sorular',
        items: [
          {
            q: 'Ücretsiz denemede hangi özellikleri kullanabilirim?',
            a: '14 günlük denemede yorum yönetimi, Pulse AI, analitik, QR Menü, Anketler, sadakat kartı ve mesai takibi açıktır; kredi kartı istenmez. Google yorumlarına panelden yanıt vermek ise Google’ın erişim onayına bağlıdır ve şu an genel kullanıma açık değildir.',
          },
          {
            q: 'Panelde hangi yorumları görürüm?',
            a: 'QR kodunuzla gelen geri bildirimleri ve Google işletme profilinizin özetini görürsünüz: Google puanınız, yorum sayınız ve Google’ın paylaştığı en fazla 5 yorum. Yemeksepeti, Tripadvisor veya Booking.com gibi platformlardaki yorumlar panele aktarılmaz; Buaze bu platformlar için yorum sayfasının bağlantısını tutar.',
          },
          {
            q: 'Özellikler hangi dillerde çalışır?',
            a: 'Panel, müşteri geri bildirim formu, denetimler ve e-postalar Türkçe ve İngilizcedir; Pulse AI taslakları da bu iki dilde hazırlanır. Anket formundaki düğmeler ve onay metinleri şu an Türkçedir.',
          },
          {
            q: 'Ekibimle birlikte kullanabilir miyim?',
            a: 'Evet. Ekip üyelerini e-postayla davet edip yönetici, personel veya görüntüleyici rolü verirsiniz; davet 7 gün geçerlidir. Her üyenin hangi işletmelere erişeceğini siz seçersiniz.',
          },
        ],
        more: { href: `${base}/faq`, label: 'Tüm soruları görün' },
      },
      ctaTitle: 'Buaze’yi kendi işletmenizde deneyin',
    };
  }

  return {
    breadcrumb: 'Features',
    primary: 'Start free trial',
    title: 'QR feedback and review management features',
    lead: 'Collect, answer and measure the feedback that comes in through your QR codes, and run your menu, surveys and staff hours from the same panel.',
    secondary: { href: `${base}/how-it-works`, label: 'See how it works' },
    listName: 'Buaze features',
    feedback: {
      title: 'Collect, answer and measure feedback',
      lead: 'The customer scans your QR code and gives a rating. Every customer sees the public review link; below your threshold they can write to you first.',
    },
    tools: {
      title: 'Menu, loyalty, survey and team tools',
      lead: 'QR Menu, the loyalty card, Surveys, staff hours and the Audit Center run in the same account; the free QR code generator and the Google profile check work without one.',
    },
    freeBadge: 'Works without an account',
    faq: {
      title: 'Questions about the features',
      items: [
        {
          q: 'Which features can I use during the free trial?',
          a: 'The 14-day trial includes review management, Pulse AI, analytics, QR Menu, Surveys, the loyalty card and staff hours, and no credit card is required. Replying to Google reviews from the panel depends on Google’s access approval and is not generally available yet.',
        },
        {
          q: 'Which reviews do I see in the panel?',
          a: 'You see the feedback that comes through your QR codes and an overview of your Google Business Profile: your Google rating, your review count and up to 5 reviews Google shares. Reviews on platforms such as Yemeksepeti, Tripadvisor or Booking.com are not imported; for those platforms Buaze keeps the link to the review page.',
        },
        {
          q: 'Which languages do the features work in?',
          a: 'The panel, the customer feedback form, audits and e-mails are in Turkish and English, and Pulse AI drafts are written in these two languages. The buttons and consent text on the survey form are in Turkish for now.',
        },
        {
          q: 'Can I use it with my team?',
          a: 'Yes. Invite teammates by e-mail and give them a manager, staff or viewer role; invitations are valid for 7 days. You choose which businesses each member can access.',
        },
      ],
      more: { href: `${base}/faq`, label: 'See all questions' },
    },
    ctaTitle: 'Try Buaze with your own business',
  };
}

function catalogCards(entries: readonly FeatureCatalogEntry[], locale: FeatureLocale, freeBadge: string) {
  return entries.map((entry) => ({
    href: `/${locale}${entry.path}`,
    title: entry.name[locale],
    photo: entry.photo,
    text: (
      <>
        <p>{entry.summary[locale]}</p>
        {entry.group === 'free' ? <p className="rt-t-sm mt-2">{freeBadge}</p> : null}
      </>
    ),
  }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) return {};
  return buildFeatureMetadata({ locale, slug: '', ...META[locale] });
}

export default async function FeaturesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isFeatureLocale(locale)) notFound();
  const copy = getCopy(locale);

  const feedbackEntries = FEATURE_CATALOG.filter((f) => f.group === 'feedback');
  const toolEntries = FEATURE_CATALOG.filter((f) => f.group !== 'feedback');

  const jsonLd = buildFeatureHubJsonLd({
    locale,
    name: copy.title,
    description: copy.lead,
    listName: copy.listName,
    items: FEATURE_CATALOG.map((entry) => ({ name: entry.name[locale], description: entry.summary[locale], path: entry.path })),
    faqs: copy.faq.items,
    photo: 'masa-karti-kafe-dikey',
  });

  return (
    <FeaturePageShell locale={locale} jsonLd={jsonLd}>
      <PhotoHero
        locale={locale}
        crumbs={[{ label: copy.breadcrumb }]}
        title={copy.title}
        lead={copy.lead}
        photo="masa-karti-kafe-dikey"
        titleId="features-title"
      >
        <div className="rt-btn-group">
          <Link href={`/${locale}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
            {copy.primary}
          </Link>
          <Link href={copy.secondary.href} className="rt-btn rt-btn--outline">
            {copy.secondary.label}
          </Link>
        </div>
        <p className="rt-t-sm rt-t-muted">{trialFactsLine(locale)}</p>
      </PhotoHero>

      <section aria-labelledby="features-feedback-title" className="py-[72px] lg:py-[112px]">
        <div className="rt-container">
          <FeatureSectionHeading id="features-feedback-title" title={copy.feedback.title} lead={copy.feedback.lead} />
          <LinkCards locale={locale} columns={2} stack className="mt-12 lg:mt-16" items={catalogCards(feedbackEntries, locale, copy.freeBadge)} />
        </div>
      </section>

      <section aria-labelledby="features-tools-title" className={FEATURE_SECTION_Y}>
        <div className="rt-container">
          <FeatureSectionHeading id="features-tools-title" title={copy.tools.title} lead={copy.tools.lead} />
          <LinkCards locale={locale} columns={2} stack className="mt-12 lg:mt-16" items={catalogCards(toolEntries, locale, copy.freeBadge)} />
        </div>
      </section>

      <FeatureFaqSection
        locale={locale}
        title={copy.faq.title}
        items={copy.faq.items}
        more={copy.faq.more}
      />

      <div className="h-10 lg:h-16" />
      <FeatureCtaSection locale={locale} title={copy.ctaTitle} />
    </FeaturePageShell>
  );
}
