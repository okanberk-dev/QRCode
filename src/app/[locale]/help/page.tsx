import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import HelpSearchBar from '@/components/marketing/HelpSearchBar';
import { FEATURE_SECTION_Y, FeatureSectionHeading } from '@/components/marketing/FeaturePageLayout';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { buildPageGraph, buildPageMetadata, itemListNode, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';
import { HELP_CATEGORIES } from '@/lib/help-categories';
import { HELP_START_HERE_SLUGS } from '@/lib/help-articles';
import HelpArticleRows from './_components/HelpArticleRows';
import HelpSupportCta from './_components/HelpSupportCta';
import { helpLabels, loadHelpArticleList } from './_lib/help-data';

/**
 * /help — help center hub: search, an editorial "start here" list and the
 * whole index, every topic with all of its guides, so a reader (and a
 * crawler) reaches any guide in one step. Static (ISR from the [locale]
 * layout, §35.12.3). JSON-LD lists only what the page shows.
 */

const PATH = '/help';

const META = {
  tr: {
    title: 'Yardım merkezi: kurulum ve kullanım rehberleri',
    description:
      'Buaze’yi kurmak ve her gün kullanmak için rehberler: QR kodları, yorum yönetimi, platform bağlantıları, ekip, faturalandırma ve KVKK, Türkçe ve İngilizce.',
  },
  en: {
    title: 'Help center: guides for setup and daily use',
    description:
      'Guides to setting up Buaze and using it day to day: QR codes, review management, platform links, your team, billing and privacy, in Turkish and English.',
  },
} as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  return buildPageMetadata({ locale: lang, path: PATH, ...META[lang] });
}

export default async function HelpCenterPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const base = `/${lang}`;
  const labels = helpLabels(lang);

  const list = await loadHelpArticleList(lang);
  const topics = HELP_CATEGORIES.map((category) => ({
    slug: category.slug,
    title: category[lang].title,
    desc: category[lang].desc,
    articles: list.filter((item) => item.category === category.slug),
  })).filter((topic) => topic.articles.length > 0);
  const startHere = HELP_START_HERE_SLUGS.map((slug) => list.find((item) => item.slug === slug)).filter(
    (item): item is (typeof list)[number] => Boolean(item),
  );

  const copy =
    lang === 'tr'
      ? {
          h1: 'Buaze yardım merkezi',
          lead: `Kurulumdan günlük kullanıma kadar adım adım rehberler: ${topics.length} konuda ${list.length} makale.`,
          topicsTitle: 'Bütün rehberler',
          startTitle: 'Önce bunları okuyun',
          startLead: 'Müşteri akışını ve günlük işi anlamaya bu rehberlerle başlayın.',
        }
      : {
          h1: 'Buaze help center',
          lead: `Step-by-step guides from setup to daily use: ${list.length} articles across ${topics.length} topics.`,
          topicsTitle: 'Every guide',
          startTitle: 'Start with these',
          startLead: 'Begin with these guides to understand the customer flow and the daily work.',
        };

  const jsonLd = buildPageGraph({
    locale: lang,
    path: PATH,
    name: copy.h1,
    description: META[lang].description,
    type: 'CollectionPage',
    crumbs: [{ name: labels.helpCenter }],
    mainEntityId: `${pageUrl(lang, PATH)}#list`,
    nodes: [
      itemListNode(
        lang,
        PATH,
        copy.topicsTitle,
        topics.flatMap((topic) => topic.articles.map((item) => ({ name: item.title, path: `/help/${item.slug}` }))),
      ),
    ],
  });

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead locale={lang} crumbs={[{ label: labels.helpCenter }]} title={copy.h1} lead={copy.lead} titleId="help-title">
          <HelpSearchBar locale={lang} />
        </PageHead>

        {startHere.length > 0 ? (
          <section aria-labelledby="help-start-title" className="rt-container pt-6 lg:pt-10">
            <FeatureSectionHeading id="help-start-title" title={copy.startTitle} lead={copy.startLead} />
            <div className="mt-10 lg:mt-14">
              <HelpArticleRows locale={lang} items={startHere} />
            </div>
          </section>
        ) : null}

        <section aria-labelledby="help-topics-title" className={FEATURE_SECTION_Y}>
          <div className="rt-container">
            <h2 id="help-topics-title" className="rt-t-h1">
              {copy.topicsTitle}
            </h2>
            <ul className="rt-ruled rt-help-index mt-12 lg:mt-16">
              {topics.map((topic) => (
                <li key={topic.slug}>
                  <h3>
                    <Link href={`${base}/help/category/${topic.slug}`} className="rt-link">
                      {topic.title}
                    </Link>
                  </h3>
                  <p>{topic.desc}</p>
                  <ul>
                    {topic.articles.map((item) => (
                      <li key={item.slug}>
                        <Link href={`${base}/help/${item.slug}`}>{item.title}</Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="rt-container pb-[72px] lg:pb-[112px]">
          <HelpSupportCta locale={lang} />
        </div>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
