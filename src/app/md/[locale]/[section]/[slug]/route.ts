import { loadMarkdownCopy } from '@/app/md/_lib/markdown-pages';
import { markdownHeaders } from '@/lib/seo/markdown';

/**
 * Markdown copy of a blog post or help article. Public address:
 * /{locale}/blog/<slug>.md and /{locale}/help/<slug>.md (rewritten here in
 * next.config.ts, because the App Router cannot match part of a segment).
 * Cached like the pages; the `Link: rel="canonical"` header points search
 * engines at the HTML page.
 */

export const revalidate = 3600;
export const dynamic = 'force-static';

export function generateStaticParams() {
  return [];
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ locale: string; section: string; slug: string }> },
): Promise<Response> {
  const { locale, section, slug } = await params;
  const copy = await loadMarkdownCopy(locale, section, slug);
  if (!copy) {
    return new Response('Not found\n', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
    });
  }
  return new Response(copy.text, { headers: markdownHeaders(copy.path) });
}
