import { prisma } from '@/lib/prisma';
import { escapeHtml } from '@/lib/email/escape';
import type { Locale } from '@/lib/translations';
import { SITE_URL } from '@/lib/site';
import { blogDateToIso } from '@/lib/blog-date';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';
import { displayBlogAuthor } from '../_lib/author';

// Rebuilt at most once an hour, and at once after a post is saved.
export const revalidate = 3600;

export function generateStaticParams() {
  return [{ locale: 'tr' }, { locale: 'en' }];
}

const FEED_LIMIT = 50;

const FEED_META: Record<Locale, { title: string; description: string }> = {
  tr: {
    title: 'Buaze Blog',
    description:
      'Müşteri yorumları, QR ile geri bildirim toplama ve dijital itibar yönetimi üzerine yazılar.',
  },
  en: {
    title: 'Buaze Blog',
    description: 'Articles on customer reviews, collecting feedback with QR codes and online reputation.',
  },
};

function toRfc822(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  // Fall back to "now" if the string was unparseable; never emit Invalid Date.
  if (isNaN(d.getTime())) return new Date().toUTCString();
  return d.toUTCString();
}

/**
 * Publication date of a post. `date` is a display string ("3 Haziran 2026"),
 * which `new Date()` cannot parse, so it goes through the blog date parser;
 * the row's creation time is the fallback.
 */
function publishedAt(post: { date: string; createdAt: Date }): Date {
  const iso = post.date ? blogDateToIso(post.date) : null;
  return iso ? new Date(iso) : post.createdAt;
}

const IMAGE_TYPE: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** The cover, when it is a plain picture file on this site. */
function mediaTag(cover: string): string[] {
  const type = IMAGE_TYPE[/^\/images\/[\w./-]+\.([a-z]+)$/i.exec(cover)?.[1]?.toLowerCase() ?? ''];
  return type ? [`      <media:content url="${SITE_URL}${cover}" medium="image" type="${type}" />`] : [];
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ locale: string }> }
): Promise<Response> {
  const { locale: rawLocale } = await params;
  const locale: Locale = rawLocale === 'en' ? 'en' : 'tr';
  const meta = FEED_META[locale];
  const feedUrl = `${SITE_URL}/${locale}/blog/rss.xml`;
  const channelLink = `${SITE_URL}/${locale}/blog`;

  // A database error is thrown on purpose: Next.js keeps the last good feed
  // and tries again, instead of caching an empty one.
  const rows = await prisma.blogPost.findMany({
    where: { isActive: true, locale },
    // `date` is a display string and sorts alphabetically; creation time
    // gives the real publishing order.
    orderBy: { createdAt: 'desc' },
    take: FEED_LIMIT,
    select: {
      slug: true,
      title: true,
      description: true,
      date: true,
      createdAt: true,
      updatedAt: true,
      author: true,
      coverImage: true,
    },
  });
  const posts = rows.filter((post) => !isRetiredBlogPost(locale, post.slug));

  const items = posts
    .map((post) => {
      const link = `${SITE_URL}/${locale}/blog/${post.slug}`;
      const pubDate = toRfc822(publishedAt(post));
      return [
        '    <item>',
        `      <title>${escapeHtml(post.title)}</title>`,
        `      <link>${link}</link>`,
        `      <guid isPermaLink="true">${link}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        // RSS 2.0 <author> must be an e-mail address; a name goes in dc:creator.
        `      <dc:creator>${escapeHtml(displayBlogAuthor(post.author, locale))}</dc:creator>`,
        `      <description>${escapeHtml(post.description)}</description>`,
        ...mediaTag(post.coverImage),
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const lastBuildDate = posts.length > 0 ? toRfc822(posts[0].updatedAt) : new Date().toUTCString();

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    '  <channel>',
    `    <title>${escapeHtml(meta.title)}</title>`,
    `    <link>${channelLink}</link>`,
    `    <description>${escapeHtml(meta.description)}</description>`,
    `    <language>${locale}</language>`,
    `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
    `    <atom:link href="${feedUrl}" rel="self" type="application/rss+xml" />`,
    `    <image><url>${SITE_URL}/images/buaze-logo-600.png</url><title>${escapeHtml(meta.title)}</title><link>${channelLink}</link></image>`,
    items,
    '  </channel>',
    '</rss>',
  ].join('\n');

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=7200',
    },
  });
}
