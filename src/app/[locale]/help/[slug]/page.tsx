import { metaDescription } from '@/lib/seo/meta-description';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { jsonLdString } from '@/lib/seo/json-ld';
import { SITE_URL } from '@/lib/site';
import { ORGANIZATION_ID } from '@/lib/company-constants';
import { Breadcrumbs } from '@/components/marketing/ritim/blocks';
import { buildPageGraph, buildPageMetadata, howToNode, ogImage, pageUrl as absoluteUrl } from '@/lib/seo/page';
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { sanitizeBlogContent } from '@/lib/blog-content';
import type { Locale } from '@/lib/translations';
import { CATEGORY_BY_SLUG } from '@/lib/help-categories';
import { getStaticHelpArticle, inlineToPlain } from '@/lib/help-articles';
import HelpArticleBody, { HelpInline, helpArticleToc, type HelpTocEntry } from '../_components/HelpArticleBody';
import HelpArticleRows from '../_components/HelpArticleRows';
import HelpSupportCta from '../_components/HelpSupportCta';
import { helpArticleMetaTitle, helpLabels, loadHelpArticle, loadHelpArticleList } from '../_lib/help-data';

/**
 * /help/[slug] — one help article. Static articles render from their
 * structured body (HelpArticleBody); database articles render sanitized
 * HTML. Static page: no headers()/cookies()/searchParams (§35.12.3); ISR
 * from the [locale] layout. JSON-LD (Article, BreadcrumbList, FAQPage) is
 * built from the same content the page shows.
 */

interface PageParams {
  params: Promise<{ locale: Locale; slug: string }>;
}

// Nothing is prerendered at build time: each article is rendered on its
// first request and then cached (ISR). Unknown slugs return 404.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageParams): Promise<Metadata> {
  const { locale, slug } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const loaded = await loadHelpArticle(lang, slug);
  if (!loaded) {
    return { title: lang === 'tr' ? 'Makale bulunamadı' : 'Article not found', robots: { index: false, follow: true } };
  }
  const { article } = loaded;
  const title = helpArticleMetaTitle(article.title, lang);
  const description = metaDescription(
    article.excerpt ||
    (lang === 'tr' ? `${article.title}: Buaze yardım merkezi rehberi.` : `${article.title}: a Buaze help center guide.`),
  );
  const other = lang === 'tr' ? 'en' : 'tr';
  const hasOther = loaded.kind === 'static' && Boolean(getStaticHelpArticle(other, slug));
  const meta = buildPageMetadata({ locale: lang, path: `/help/${slug}`, title, description });
  return {
    ...meta,
    // Every guide shares the picture of its topic page.
    openGraph: {
      ...meta.openGraph,
      type: 'article',
      modifiedTime: article.updatedAt.toISOString(),
      images: [{ ...ogImage(lang, `/help/category/${article.category}`), alt: article.title }],
    },
    alternates: {
      // Only advertise the other language when that guide really exists.
      ...(hasOther ? meta.alternates : { canonical: `/${lang}/help/${slug}` }),
      // Plain copy for AI systems (src/app/md).
      types: { 'text/markdown': `/${lang}/help/${slug}.md` },
    },
  };
}

function slugifyHeading(value: string) {
  return value
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/** Adds ids to <h2> tags of database HTML and returns them for the contents list. */
function anchorHtmlHeadings(html: string): { html: string; toc: HelpTocEntry[] } {
  const toc: HelpTocEntry[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h2>(.*?)<\/h2>/gi, (_match, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const base = slugifyHeading(text) || 'bolum';
    let id = base;
    let n = 2;
    while (used.has(id)) id = `${base}-${n++}`;
    used.add(id);
    toc.push({ id, label: text });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, toc };
}

export default async function HelpArticlePage({ params }: PageParams) {
  const { locale, slug } = await params;
  const lang = locale === 'en' ? 'en' : 'tr';
  const isTr = lang === 'tr';
  const loaded = await loadHelpArticle(lang, slug);
  if (!loaded) notFound();

  const { article } = loaded;
  const category = CATEGORY_BY_SLUG[article.category];
  if (!category) notFound();
  const categoryTitle = category[lang].title;
  const labels = helpLabels(lang);
  const base = `/${lang}`;
  const path = `/help/${slug}`;
  const pageUrl = absoluteUrl(lang, path);

  const list = await loadHelpArticleList(lang);
  const related = list.filter((item) => item.category === article.category && item.slug !== article.slug).slice(0, 3);

  const struct = loaded.kind === 'static' ? loaded.article.bodyStruct : undefined;
  let tocEntries: HelpTocEntry[] = [];
  let dbHtml: string | null = null;
  if (struct) {
    const toc = helpArticleToc(struct, lang);
    tocEntries = [...toc.sections, ...(toc.checklist ? [toc.checklist] : []), ...(toc.faq ? [toc.faq] : [])];
  } else if (loaded.kind === 'db') {
    const anchored = anchorHtmlHeadings(sanitizeBlogContent(loaded.article.body));
    dbHtml = anchored.html;
    tocEntries = anchored.toc.slice(0, 10);
  }

  const updatedLabel = article.updatedAt.toLocaleDateString(isTr ? 'tr-TR' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: resolveDisplayTimeZone(),
  });

  const copy = isTr
    ? { updated: 'Güncelleme', contents: 'Bu sayfada', related: 'Bu konudaki diğer rehberler', seeAll: 'Konudaki tüm rehberler' }
    : { updated: 'Updated', contents: 'On this page', related: 'More guides on this topic', seeAll: 'All guides on this topic' };

  // A guide with numbered steps is also described as a HowTo; the steps are
  // the visible list, so the two can never differ.
  const steps = struct?.sections.find((section) => section.ordered && (section.items?.length ?? 0) > 1);
  const share = ogImage(lang, `/help/category/${article.category}`);
  const jsonLd = buildPageGraph({
    locale: lang,
    path,
    name: article.title,
    description: article.excerpt || article.title,
    crumbs: [
      { name: labels.helpCenter, path: '/help' },
      { name: categoryTitle, path: `/help/category/${article.category}` },
      { name: article.title },
    ],
    faqs: struct?.faq.map((item) => ({ q: item.q, a: inlineToPlain(item.a) })) ?? [],
    mainEntityId: `${pageUrl}#article`,
    extra: {
      dateModified: article.updatedAt.toISOString(),
      speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#article-title', '.rt-help-short'] },
    },
    nodes: [
      {
        '@type': 'Article',
        '@id': `${pageUrl}#article`,
        url: pageUrl,
        headline: article.title,
        description: article.excerpt || undefined,
        inLanguage: isTr ? 'tr-TR' : 'en-US',
        datePublished: article.updatedAt.toISOString(),
        dateModified: article.updatedAt.toISOString(),
        image: { '@type': 'ImageObject', url: `${SITE_URL}${share.url}`, width: share.width, height: share.height },
        author: { '@id': ORGANIZATION_ID },
        publisher: { '@id': ORGANIZATION_ID },
        mainEntityOfPage: { '@id': `${pageUrl}#webpage` },
        articleSection: categoryTitle,
      },
      ...(steps
        ? [
            howToNode(lang, path, {
              name: article.title,
              description: article.excerpt || undefined,
              steps: (steps.items ?? []).map((item, i) => ({
                title: isTr ? `${i + 1}. adım` : `Step ${i + 1}`,
                body: inlineToPlain(item),
              })),
              anchor: tocEntries.find((entry) => entry.label === steps.title)?.id,
            }),
          ]
        : []),
    ],
  });

  const toc = (
    <ol>
      {tocEntries.map((entry) => (
        <li key={entry.id}>
          <a href={`#${entry.id}`}>{entry.label}</a>
        </li>
      ))}
    </ol>
  );

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content">
        <article aria-labelledby="article-title" className="rt-container">
          <Breadcrumbs
            locale={lang}
            items={[
              { label: labels.helpCenter, href: `${base}/help` },
              { label: categoryTitle, href: `${base}/help/category/${article.category}` },
            ]}
          />
          <header className="rt-post-head rt-post-head--guide">
            <h1 id="article-title" className="rt-t-h1">
              {article.title}
            </h1>
            {struct?.lead || article.excerpt ? (
              <p className="rt-t-lead">{struct ? <HelpInline text={struct.lead} locale={lang} /> : article.excerpt}</p>
            ) : null}
            <p className="rt-byline">
              <span>
                {copy.updated}: <time dateTime={article.updatedAt.toISOString()}>{updatedLabel}</time>
              </span>
            </p>
          </header>

          <div className="rt-article rt-article--guide">
            <aside className="rt-article__aside">
              {tocEntries.length > 1 ? (
                <nav aria-label={copy.contents} className="rt-toc">
                  <p>{copy.contents}</p>
                  {toc}
                </nav>
              ) : null}
            </aside>
            <div className="rt-article__body">
              {tocEntries.length > 1 ? (
                <details className="rt-toc rt-toc--mobile">
                  <summary>{copy.contents}</summary>
                  {toc}
                </details>
              ) : null}
              {struct ? (
                <HelpArticleBody body={struct} locale={lang} />
              ) : (
                <div className="rt-prose" dangerouslySetInnerHTML={{ __html: dbHtml ?? '' }} />
              )}
            </div>
          </div>
        </article>

        {related.length > 0 ? (
          <section aria-labelledby="help-related-title" className="rt-container pb-[72px] lg:pb-[112px]">
            <div className="rt-section-head">
              <h2 id="help-related-title" className="rt-t-h2">
                {copy.related}
              </h2>
              <Link href={`${base}/help/category/${article.category}`} className="rt-link-arrow">
                {copy.seeAll}
              </Link>
            </div>
            <HelpArticleRows locale={lang} items={related} />
          </section>
        ) : null}

        <div className="rt-container pb-[72px] lg:pb-[112px]">
          <HelpSupportCta locale={lang} />
        </div>
      </main>
      <MarketingFooter locale={lang} />
    </div>
  );
}
