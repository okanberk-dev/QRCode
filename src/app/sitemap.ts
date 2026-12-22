import { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { HELP_CATEGORIES } from '@/lib/help-categories';
import { STATIC_HELP_ARTICLES } from '@/lib/help-articles';
import { siteImage, siteImageBySrc, type SiteImageName } from '@/components/marketing/ritim/media';
import { LEGAL_PUBLIC_PAGES } from '@/lib/legal/public-pages';
import { discoverPublicRoutes } from '@/lib/seo/route-discovery';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';
import { resolveBlogPair } from '@/lib/blog-translation-pairs-static';
import { pageDate } from '@/lib/seo/page';
import PAGE_IMAGES from '@/lib/seo/page-images.generated.json';
import { SITE_URL } from '@/lib/site';
import { isIndexableMenu } from '@/lib/seo/indexable-menu';

export const revalidate = 3600;

const BASE_URL = SITE_URL;

/** The registry pictures a page shows, as absolute URLs (`<image:image>`). */
function pageImages(path: string, locale: 'tr' | 'en'): { images?: string[] } {
  const names = (PAGE_IMAGES as Record<string, string[]>)[path];
  return names ? { images: names.map((name) => `${BASE_URL}${siteImage(name as SiteImageName, locale).src}`) } : {};
}

/** Pages whose address differs per language (/tr/gizlilik ↔ /en/privacy). */
function counterpart(path: string): { tr: string; en: string } | null {
  const page = LEGAL_PUBLIC_PAGES.find((item) => item.slug.tr !== item.slug.en && Object.values(item.slug).includes(path));
  return page ? { tr: `${BASE_URL}/tr/${page.slug.tr}`, en: `${BASE_URL}/en/${page.slug.en}` } : null;
}

const LEGAL_KEY = new Map(
  LEGAL_PUBLIC_PAGES.flatMap((page) => [
    [`tr/${page.slug.tr}`, page.key] as const,
    [`en/${page.slug.en}`, page.key] as const,
  ]),
);

/**
 * Posts and legal texts live in the database. A failed read is thrown on
 * purpose: Next.js then keeps the last good sitemap and tries again, while a
 * sitemap without its posts would be served for an hour.
 */
async function databaseRows() {
  const [posts, legal] = await prisma.$transaction([
    prisma.blogPost.findMany({
      where: { isActive: true },
      select: { slug: true, locale: true, updatedAt: true, translationGroupId: true, coverImage: true },
    }),
    prisma.legalDocument.findMany({ where: { isActive: true }, select: { key: true, locale: true, updatedAt: true } }),
  ]);
  return {
    posts: posts.filter((post) => !isRetiredBlogPost(post.locale, post.slug)),
    legalDates: new Map(legal.map((doc) => [`${doc.locale}/${doc.key}`, doc.updatedAt])),
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sitemapEntries: MetadataRoute.Sitemap = [];
  const { posts, legalDates } = await databaseRows();
  const newestPost = { tr: '', en: '' };
  for (const post of posts) {
    const day = post.updatedAt.toISOString().slice(0, 10);
    if ((post.locale === 'tr' || post.locale === 'en') && day > newestPost[post.locale]) newestPost[post.locale] = day;
  }

  /** The day the content of a page last changed; unknown dates stay out. */
  const changedOn = (path: string, locale: 'tr' | 'en'): string | Date | undefined => {
    const legalKey = LEGAL_KEY.get(`${locale}/${path}`);
    if (legalKey) return legalDates.get(`${locale}/${legalKey}`);
    const own = pageDate(path);
    // The blog index changes with its newest post.
    return path === 'blog' && newestPost[locale] > (own ?? '') ? newestPost[locale] : own;
  };

  // Marketing routes from src/app/[locale]/, listed at build time by
  // scripts/generate-public-routes.mjs (new pages are picked up on the next
  // build; redirect aliases + auth/dashboard surfaces are skipped).
  // lastmod is the day the page's content last changed (git, see
  // scripts/generate-page-facts.mjs), never the time of this regeneration:
  // stamping every row with "now" teaches Google to ignore lastmod.
  for (const route of discoverPublicRoutes()) {
    const suffix = route.path ? `/${route.path}` : '';
    const own = { tr: `${BASE_URL}/tr${suffix}`, en: `${BASE_URL}/en${suffix}` };
    const pair = counterpart(route.path) ?? own;
    // hreflang on both rows (Google wants the annotation on every URL of the
    // cluster), x-default → TR (CLAUDE.md §35.12).
    const alternates = { languages: { ...pair, 'x-default': pair.tr } };
    for (const locale of route.locales ?? (['tr', 'en'] as const)) {
      const changed = changedOn(route.path, locale);
      sitemapEntries.push({
        url: own[locale],
        ...(changed ? { lastModified: changed } : {}),
        changeFrequency: route.changefreq,
        priority: locale === 'tr' ? route.priority : Math.max(0, Math.round((route.priority - 0.1) * 10) / 10),
        alternates,
        ...pageImages(route.path, locale),
      });
    }
  }

  // Blog posts. Translated pairs (same translationGroupId, or an older pair
  // listed in blog-translation-pairs-static) carry hreflang alternates, like
  // the <link rel="alternate"> tags the post page itself emits.
  const groups = new Map<string, { tr?: string; en?: string }>();
  const published = new Set(posts.map((post) => `${post.locale}/${post.slug}`));
  for (const post of posts) {
    if (!post.translationGroupId) continue;
    const g = groups.get(post.translationGroupId) ?? {};
    if (post.locale === 'tr' || post.locale === 'en') g[post.locale] = post.slug;
    groups.set(post.translationGroupId, g);
  }
  for (const post of posts) {
    const locale = post.locale === 'en' ? 'en' : 'tr';
    const other = locale === 'en' ? 'tr' : 'en';
    const known = resolveBlogPair(post.slug, locale, other);
    const pair: { tr?: string; en?: string } = {
      ...(known && published.has(`${other}/${known}`) ? { [locale]: post.slug, [other]: known } : {}),
      ...(post.translationGroupId ? groups.get(post.translationGroupId) : {}),
    };
    sitemapEntries.push({
      url: `${BASE_URL}/${post.locale}/blog/${post.slug}`,
      lastModified: post.updatedAt,
      changeFrequency: 'monthly',
      priority: 0.8,
      ...(pair.tr && pair.en
        ? {
            alternates: {
              languages: {
                tr: `${BASE_URL}/tr/blog/${pair.tr}`,
                en: `${BASE_URL}/en/blog/${pair.en}`,
                'x-default': `${BASE_URL}/tr/blog/${pair.tr}`,
              },
            },
          }
        : {}),
      // Our own pictures only: a cover hosted elsewhere is not ours to list.
      ...(post.coverImage && siteImageBySrc(post.coverImage, locale) ? { images: [`${BASE_URL}${post.coverImage}`] } : {}),
    });
  }

  // Published menu pages (public restaurant menus).
  try {
    const restaurants = await prisma.restaurant.findMany({
      where: { isActive: true, menuEnabled: true, menuPublished: true },
      select: {
        slug: true,
        name: true,
        menuUpdatedAt: true,
        updatedAt: true,
        _count: { select: { menuItems: { where: { deletedAt: null, isAvailable: true } } } },
      },
    });
    restaurants
      .filter((r) => isIndexableMenu({ slug: r.slug, name: r.name, itemCount: r._count.menuItems }))
      .forEach((r) => {
        sitemapEntries.push({
          url: `${BASE_URL}/menu/${r.slug}`,
          lastModified: r.menuUpdatedAt ?? r.updatedAt,
          changeFrequency: 'weekly',
          priority: 0.6,
        });
      });
  } catch (error) {
    console.error('Sitemap menu fetch error:', error);
  }

  // Help articles — DB takes precedence; static array fills gaps so the
  // sitemap is never empty in preview deploys before schema migration.
  const seenArticleKeys = new Set<string>();
  // A category page lists its articles, so it changes with the newest of them.
  const newestInCategory = new Map<string, Date>();
  const noteArticle = (a: { locale: string; category: string; updatedAt: Date }) => {
    const key = `${a.locale}/${a.category}`;
    const known = newestInCategory.get(key);
    if (!known || a.updatedAt > known) newestInCategory.set(key, a.updatedAt);
  };
  try {
    const dbArticles = await prisma.helpArticle.findMany({
      // Rows whose category was removed (e.g. api-webhook) return 404 on
      // the help pages, so they must not be listed either.
      where: { isPublished: true, category: { in: HELP_CATEGORIES.map((c) => c.slug) } },
      select: { slug: true, locale: true, category: true, updatedAt: true },
    });
    dbArticles.forEach((a) => {
      noteArticle(a);
      seenArticleKeys.add(`${a.locale}:${a.slug}`);
      sitemapEntries.push({
        url: `${BASE_URL}/${a.locale}/help/${a.slug}`,
        lastModified: a.updatedAt,
        changeFrequency: 'monthly',
        priority: a.locale === 'tr' ? 0.7 : 0.6,
      });
    });
  } catch (error) {
    console.error('Sitemap help articles fetch error:', error);
  }
  // Static TR/EN pairs share a slug (§22.9). The article page emits hreflang
  // only when both locales are served from the static array, so the sitemap
  // annotates exactly those pairs (same rule, reciprocal on both rows).
  const staticServed = new Set(
    STATIC_HELP_ARTICLES.filter((a) => !seenArticleKeys.has(`${a.locale}:${a.slug}`)).map(
      (a) => `${a.locale}:${a.slug}`,
    ),
  );
  STATIC_HELP_ARTICLES.forEach((a) => {
    const key = `${a.locale}:${a.slug}`;
    if (seenArticleKeys.has(key)) return;
    noteArticle(a);
    const paired = staticServed.has(`tr:${a.slug}`) && staticServed.has(`en:${a.slug}`);
    sitemapEntries.push({
      url: `${BASE_URL}/${a.locale}/help/${a.slug}`,
      lastModified: a.updatedAt,
      changeFrequency: 'monthly',
      priority: a.locale === 'tr' ? 0.7 : 0.6,
      ...(paired
        ? {
            alternates: {
              languages: {
                tr: `${BASE_URL}/tr/help/${a.slug}`,
                en: `${BASE_URL}/en/help/${a.slug}`,
                'x-default': `${BASE_URL}/tr/help/${a.slug}`,
              },
            },
          }
        : {}),
    });
  });

  // Help center category URLs (both locales, alternates linked).
  HELP_CATEGORIES.forEach((cat) => {
    const urls = { tr: `${BASE_URL}/tr/help/category/${cat.slug}`, en: `${BASE_URL}/en/help/category/${cat.slug}` };
    for (const locale of ['tr', 'en'] as const) {
      const changed = newestInCategory.get(`${locale}/${cat.slug}`);
      sitemapEntries.push({
        url: urls[locale],
        ...(changed ? { lastModified: changed } : {}),
        changeFrequency: 'monthly',
        priority: locale === 'tr' ? 0.7 : 0.6,
        alternates: { languages: { ...urls, 'x-default': urls.tr } },
      });
    }
  });

  // De-duplicate by URL — static slug pages (e.g. blog/google-2026) are surfaced by both the filesystem walk and
  // the DB query if a matching row exists. Keep the entry from whichever
  // source ran first; later sources are skipped.
  const seenUrls = new Set<string>();
  return sitemapEntries.filter((entry) => {
    if (seenUrls.has(entry.url)) return false;
    seenUrls.add(entry.url);
    return true;
  });
}
