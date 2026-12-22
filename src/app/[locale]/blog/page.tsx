import type { Metadata } from 'next';
import MarketingNavbar from '@/components/marketing/MarketingNavbar';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { PageHead } from '@/components/marketing/ritim/blocks';
import { jsonLdString } from '@/lib/seo/json-ld';
import { SITE_URL } from '@/lib/site';
import { buildPageGraph, buildPageMetadata, pageUrl } from '@/lib/seo/page';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';
import { ORGANIZATION_ID } from '@/lib/company-constants';
import { blogDateToIso } from '@/lib/blog-date';
import { prisma } from '@/lib/prisma';
import type { Locale } from '@/lib/translations';
import BlogIndexList, { type BlogCard } from './_components/BlogIndexList';
import NewsletterBanner from './_components/NewsletterBanner';
import { coverFor } from './_lib/cover';

/**
 * /blog — statically generated (ISR, 1 h). The category filter runs on the
 * client over the full, server-rendered list, so the page never reads
 * searchParams (that used to force a render on every request and linked to
 * robots-blocked ?cat= URLs). Posts and bylines come from the DB.
 */

export const revalidate = 3600;

type Lang = 'tr' | 'en';

const META = {
  tr: {
    title: 'Blog: yorum yönetimi ve QR geri bildirim rehberleri',
    description:
      'Restoran, otel, klinik ve mağazalar için yorum yönetimi, QR kodla müşteri geri bildirimi toplama ve müşteri deneyimi üzerine rehberler ve yazılar.',
  },
  en: {
    title: 'Blog: guides to review management and QR feedback',
    description:
      'Guides and articles for restaurants, hotels, clinics and shops on review management, collecting customer feedback with QR codes and customer experience.',
  },
} as const;

const COPY = {
  tr: {
    h1: 'Yorum yönetimi blogu',
    lead: 'Restoran, otel, klinik ve mağazalar için yorum yönetimi, QR kodla geri bildirim toplama ve müşteri deneyimi üzerine yazılar.',
    rss: 'RSS ile takip edin',
    all: 'Tümü',
    filterGroup: 'Kategoriye göre filtrele',
    results: '{n} yazı gösteriliyor',
    empty: 'Henüz yayımlanmış bir yazı yok.',
  },
  en: {
    h1: 'Review management blog',
    lead: 'Articles for restaurants, hotels, clinics and shops on review management, collecting feedback with QR codes and customer experience.',
    rss: 'Follow via RSS',
    all: 'All',
    filterGroup: 'Filter by category',
    results: 'Showing {n} posts',
    empty: 'No posts have been published yet.',
  },
} as const;

/** Filter key → tag variants (TR + EN, whichever language the admin tagged in). */
const FILTER_TAGS: Record<string, { label: { tr: string; en: string }; tags: string[] }> = {
  guide: { label: { tr: 'Rehber', en: 'Guide' }, tags: ['rehber', 'guide', 'kılavuz'] },
  strategy: { label: { tr: 'Strateji', en: 'Strategy' }, tags: ['strateji', 'strategy', 'büyüme', 'growth'] },
  industry: { label: { tr: 'Sektör', en: 'Industry' }, tags: ['sektör', 'industry'] },
  product: { label: { tr: 'Ürün', en: 'Product' }, tags: ['ürün', 'product'] },
};

function categoriesFor(tags: string[]): string[] {
  const lower = tags.map((t) => t.toLocaleLowerCase('tr-TR').trim());
  return Object.entries(FILTER_TAGS)
    .filter(([, def]) => def.tags.some((tag) => lower.includes(tag)))
    .map(([key]) => key);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const lang: Lang = locale === 'en' ? 'en' : 'tr';
  const meta = buildPageMetadata({ locale: lang, path: '/blog', ...META[lang] });
  return {
    ...meta,
    alternates: { ...meta.alternates, types: { 'application/rss+xml': `${SITE_URL}/${lang}/blog/rss.xml` } },
  };
}

export default async function BlogIndexPage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  const lang: Lang = locale === 'en' ? 'en' : 'tr';
  const copy = COPY[lang];
  const url = pageUrl(lang, '/blog');

  // No catch on purpose: if a revalidation fails, ISR keeps serving the last
  // good page instead of caching an empty list for an hour.
  const rows = await prisma.blogPost.findMany({
    where: { locale: lang, isActive: true },
    orderBy: { createdAt: 'desc' },
    // List fields only — the index never renders the post body.
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      coverImage: true,
      date: true,
      readTime: true,
      tags: true,
    },
  });

  // A row whose address redirects to a newer slug would be listed twice.
  const posts: BlogCard[] = rows
    .filter((row) => !isRetiredBlogPost(lang, row.slug))
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description ?? '',
      coverImage: coverFor(row.coverImage),
      date: row.date,
      dateIso: blogDateToIso(row.date),
      readTime: row.readTime,
      categories: categoriesFor(row.tags ?? []),
    }));

  const filters = Object.entries(FILTER_TAGS)
    .filter(([key]) => posts.some((p) => p.categories.includes(key)))
    .map(([key, def]) => ({ key, label: def.label[lang] }));

  const jsonLd = buildPageGraph({
    locale: lang,
    path: '/blog',
    name: copy.h1,
    description: META[lang].description,
    type: 'CollectionPage',
    crumbs: [{ name: 'Blog' }],
    mainEntityId: `${url}#blog`,
    nodes: [
      {
        '@type': 'Blog',
        '@id': `${url}#blog`,
        url,
        name: copy.h1,
        description: META[lang].description,
        inLanguage: lang === 'tr' ? 'tr-TR' : 'en-US',
        publisher: { '@id': ORGANIZATION_ID },
        ...(posts.length > 0
          ? {
              blogPost: posts.map((p) => ({
                '@type': 'BlogPosting',
                '@id': `${url}/${p.slug}#article`,
                headline: p.title,
                url: `${url}/${p.slug}`,
                ...(p.dateIso ? { datePublished: p.dateIso } : {}),
              })),
            }
          : {}),
      },
    ],
  });

  return (
    <div className="min-h-screen bg-white">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <MarketingNavbar locale={lang} />
      <main id="main-content" className="pb-[72px] lg:pb-[112px]">
        <PageHead locale={lang} crumbs={[{ label: 'Blog' }]} title={copy.h1} lead={copy.lead} titleId="blog-title">
          <a href={`/${lang}/blog/rss.xml`} className="rt-link-arrow">
            {copy.rss}
          </a>
        </PageHead>

        {posts.length > 0 ? (
          <BlogIndexList
            locale={lang}
            posts={posts}
            filters={filters}
            labels={{ all: copy.all, filterGroup: copy.filterGroup, results: copy.results }}
          />
        ) : (
          <div className="rt-container">
            <p className="rt-t-lead">{copy.empty}</p>
          </div>
        )}

        <div className="mt-[72px] lg:mt-[112px]">
          <NewsletterBanner locale={lang} />
        </div>
      </main>
      <MarketingFooter locale={lang} newsletter={false} />
    </div>
  );
}
