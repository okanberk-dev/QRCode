import { prisma } from '@/lib/prisma';
import { blogDateToIso } from '@/lib/blog-date';
import { sanitizeBlogContent } from '@/lib/blog-content';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';
import { displayBlogAuthor } from '@/app/[locale]/blog/_lib/author';
import { loadHelpArticle } from '@/app/[locale]/help/_lib/help-data';
import { helpBodyToMarkdown, htmlToMarkdown, markdownDocument, type MarkdownLocale } from '@/lib/seo/markdown';

/** Loads one blog post or help article as a Markdown file (server only). */

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface MarkdownCopy {
  /** Path of the HTML page. */
  path: string;
  text: string;
}

async function blogCopy(locale: MarkdownLocale, slug: string): Promise<MarkdownCopy | null> {
  if (isRetiredBlogPost(locale, slug)) return null;
  const post = await prisma.blogPost.findUnique({
    where: { slug_locale: { slug, locale } },
    select: {
      title: true,
      description: true,
      content: true,
      date: true,
      author: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!post?.isActive) return null;
  const path = `/${locale}/blog/${slug}`;
  const iso = post.date ? blogDateToIso(post.date) : null;
  return {
    path,
    text: markdownDocument({
      locale,
      title: post.title,
      summary: post.description,
      path,
      author: displayBlogAuthor(post.author, locale),
      published: iso ? new Date(iso) : post.createdAt,
      updated: post.updatedAt,
      body: htmlToMarkdown(sanitizeBlogContent(post.content)),
    }),
  };
}

async function helpCopy(locale: MarkdownLocale, slug: string): Promise<MarkdownCopy | null> {
  const loaded = await loadHelpArticle(locale, slug);
  if (!loaded) return null;
  const { article } = loaded;
  const body =
    loaded.kind === 'static' && loaded.article.bodyStruct
      ? helpBodyToMarkdown(loaded.article.bodyStruct, locale)
      : htmlToMarkdown(sanitizeBlogContent(article.body));
  const path = `/${locale}/help/${slug}`;
  return {
    path,
    text: markdownDocument({ locale, title: article.title, summary: article.excerpt, path, updated: article.updatedAt, body }),
  };
}

/**
 * A database error is thrown on purpose: Next.js then keeps serving the last
 * good copy and tries again shortly, while a returned 404 would be cached.
 */
export async function loadMarkdownCopy(locale: string, section: string, slug: string): Promise<MarkdownCopy | null> {
  if ((locale !== 'tr' && locale !== 'en') || slug.length > 160 || !SLUG_RE.test(slug)) return null;
  if (section === 'blog') return blogCopy(locale, slug);
  if (section === 'help') return helpCopy(locale, slug);
  return null;
}
