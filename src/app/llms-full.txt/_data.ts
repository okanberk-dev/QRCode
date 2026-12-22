import { prisma } from '@/lib/prisma';
import { blogDateToIso } from '@/lib/blog-date';
import { sanitizeBlogContent } from '@/lib/blog-content';
import { HELP_CATEGORIES } from '@/lib/help-categories';
import { getStaticHelpArticles } from '@/lib/help-articles';
import { getSectorDirectory } from '@/app/[locale]/solutions/_components/sector-directory';
import { loadLlmsPrices } from '@/lib/seo/llms-prices';
import { buildLlmsFull, type LlmsHelpArticle, type LlmsLocale, type LlmsPost } from '@/lib/seo/llms-full';
import { helpBodyToMarkdown, htmlToMarkdown } from '@/lib/seo/markdown';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';

/** Loads everything /llms-full.txt prints in one language. */

const CATEGORY_RANK = new Map(HELP_CATEGORIES.map((category, index) => [category.slug, index]));

/** Static guides, replaced or hidden by a database row with the same slug (as in the help center). */
async function helpArticles(locale: LlmsLocale): Promise<LlmsHelpArticle[]> {
  const articles = new Map<string, LlmsHelpArticle & { order: number }>();
  for (const a of getStaticHelpArticles(locale)) {
    if (!a.bodyStruct) continue;
    articles.set(a.slug, {
      slug: a.slug,
      category: a.category,
      title: a.title,
      order: a.order,
      markdown: helpBodyToMarkdown(a.bodyStruct, locale, 4),
    });
  }
  try {
    const rows = await prisma.helpArticle.findMany({
      where: { locale },
      select: { slug: true, category: true, title: true, body: true, order: true, isPublished: true },
    });
    for (const row of rows) {
      if (!row.isPublished || !CATEGORY_RANK.has(row.category)) articles.delete(row.slug);
      else articles.set(row.slug, { ...row, markdown: htmlToMarkdown(sanitizeBlogContent(row.body), 2) });
    }
  } catch {
    // Table missing or database unreachable: the static list is complete.
  }
  return [...articles.values()].sort(
    (a, b) => (CATEGORY_RANK.get(a.category) ?? 99) - (CATEGORY_RANK.get(b.category) ?? 99) || a.order - b.order,
  );
}

async function blogPosts(locale: LlmsLocale): Promise<LlmsPost[]> {
  try {
    const rows = await prisma.blogPost.findMany({
      where: { isActive: true, locale },
      orderBy: { createdAt: 'desc' },
      select: { slug: true, title: true, description: true, date: true, createdAt: true },
    });
    return rows
      .filter((row) => !isRetiredBlogPost(locale, row.slug))
      .map((row) => ({
        slug: row.slug,
        title: row.title,
        description: row.description,
        published: ((row.date && blogDateToIso(row.date)) || row.createdAt.toISOString()).slice(0, 10),
      }));
  } catch (err) {
    console.error('[llms-full.txt] blog read failed', { error: (err as Error).message });
    return [];
  }
}

export async function llmsFullResponse(locale: LlmsLocale): Promise<Response> {
  const [prices, help, posts] = await Promise.all([loadLlmsPrices(), helpArticles(locale), blogPosts(locale)]);
  const sectors = getSectorDirectory().flatMap((group) =>
    group.entries.map((entry) => ({ slug: entry.slug, name: entry.name[locale], where: entry.where?.[locale] })),
  );
  return new Response(buildLlmsFull({ locale, prices, sectors, help, posts }), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
