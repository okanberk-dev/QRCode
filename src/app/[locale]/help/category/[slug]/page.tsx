import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import HelpSearchBar from '@/components/marketing/HelpSearchBar';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { metaDescription } from '@/lib/seo/meta-description';
import { buildPageGraph, buildPageMetadata, itemListNode, pageUrl } from '@/lib/seo/page';
import type { Locale } from '@/lib/translations';
import { CATEGORY_BY_SLUG, HELP_CATEGORIES } from '@/lib/help-categories';
import HelpArticleRows from '../../_components/HelpArticleRows';
import HelpSupportCta from '../../_components/HelpSupportCta';
import { countByCategory, helpLabels, loadHelpArticleList } from '../../_lib/help-data';

/**
 * /help/category/[slug] — every article in one help topic, in the editorial
 * order. Static (ISR from the [locale] layout, §35.12.3); the topics are
 * prerendered for both locales. Unknown topics (including the removed
 * `api-webhook`) return 404.
 */

interface PageParams {
  params: Promise<{ locale: Locale; slug: string }>;
}

export async function generateStaticParams() {
  return HELP_CATEGORIES.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale, slug } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const category = CATEGORY_BY_SLUG[slug];
  if (!category) {
    return { title: lang === 'tr' ? 'Konu bulunamadı' : 'Topic not found', robots: { index: false, follow: true } };
  }
  return buildPageMetadata({
    locale: lang,
    path: `/help/category/${slug}`,
    title: category[lang].seoTitle,
    description: metaDescription(category[lang].seoDescription),
  });
}

export default async function HelpCategoryPage({ params }: PageParams) {
  const { locale, slug } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const category = CATEGORY_BY_SLUG[slug];
  if (!category) notFound();

  const meta = category[lang];
  const labels = helpLabels(lang);
  const base = `/${lang}`;
  const path = `/help/category/${slug}`;

  const list = await loadHelpArticleList(lang);
  const articles = list.filter((item) => item.category === slug);
  const counts = countByCategory(list);
  const otherTopics = HELP_CATEGORIES.filter((item) => item.slug !== slug && (counts[item.slug] ?? 0) > 0);

  const copy =
    lang === 'tr'
      ? { listTitle: 'Bu konudaki rehberler', empty: 'Bu konuda henüz rehber yok.', otherTopics: 'Diğer konular' }
      : { listTitle: 'Guides on this topic', empty: 'There are no guides on this topic yet.', otherTopics: 'Other topics' };

  const jsonLd = buildPageGraph({
    locale: lang,
    path,
    name: meta.title,
    description: metaDescription(meta.seoDescription),
    type: 'CollectionPage',
    crumbs: [{ name: labels.helpCenter, path: '/help' }, { name: meta.title }],
    mainEntityId: `${pageUrl(lang, path)}#list`,
    nodes: [
      itemListNode(
        lang,
        path,
        copy.listTitle,
        articles.map((item) => ({ name: item.title, path: `/help/${item.slug}`, description: item.excerpt || undefined })),
      ),
    ],
  });

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <PageHead
          locale={lang}
          crumbs={[{ label: labels.helpCenter, href: `${base}/help` }, { label: meta.title }]}
          title={meta.title}
          lead={meta.desc}
        >
          <HelpSearchBar locale={lang} />
        </PageHead>

        <section aria-labelledby="help-category-list" className="rt-container">
          <h2 id="help-category-list" className="sr-only">
            {copy.listTitle}
          </h2>
          {articles.length === 0 ? (
            <p className="rt-t-lead">{copy.empty}</p>
          ) : (
            <HelpArticleRows locale={lang} items={articles} />
          )}
        </section>

        {otherTopics.length > 0 ? (
          <section aria-labelledby="help-other-topics" className="rt-container pt-[72px] lg:pt-[112px]">
            <h2 id="help-other-topics" className="rt-t-h2">
              {copy.otherTopics}
            </h2>
            <ul className="rt-ruled mt-10">
              {otherTopics.map((item) => (
                <li key={item.slug}>
                  <h3>
                    <Link href={`${base}/help/category/${item.slug}`} className="rt-link">
                      {item[lang].title}
                    </Link>
                  </h3>
                  <p>{item[lang].desc}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="rt-container py-[72px] lg:py-[112px]">
          <HelpSupportCta locale={lang} />
        </div>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
