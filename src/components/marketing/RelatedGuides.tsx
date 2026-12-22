import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { isRetiredBlogPost } from '@/lib/seo/retired-blog';
import type { GuideSet } from '@/lib/related-guides';
import { loadHelpArticleList } from '@/app/[locale]/help/_lib/help-data';

const COPY = {
  tr: { title: 'Bu konuda rehberler', all: 'Bütün rehberler', post: 'Blog yazısı', help: 'Yardım rehberi' },
  en: { title: 'Guides on this topic', all: 'All guides', post: 'Blog post', help: 'Help guide' },
} as const;

interface GuideRow {
  href: string;
  title: string;
  text: string;
  note: string;
}

async function loadGuides(locale: 'tr' | 'en', guides: GuideSet): Promise<GuideRow[]> {
  const copy = COPY[locale];
  const slugs = guides.posts[locale].filter((slug) => !isRetiredBlogPost(locale, slug));

  let posts: { slug: string; title: string; description: string | null; readTime: string | null }[] = [];
  if (slugs.length > 0) {
    try {
      posts = await prisma.blogPost.findMany({
        where: { locale, isActive: true, slug: { in: [...slugs] } },
        select: { slug: true, title: true, description: true, readTime: true },
      });
    } catch {
      // The help guides below still render.
    }
  }

  const help = guides.help.length > 0 ? await loadHelpArticleList(locale) : [];
  return [
    ...slugs.flatMap((slug) => {
      const post = posts.find((p) => p.slug === slug);
      if (!post) return [];
      return {
        href: `/${locale}/blog/${slug}`,
        title: post.title,
        text: post.description ?? '',
        note: post.readTime ? `${copy.post}, ${post.readTime}` : copy.post,
      };
    }),
    ...guides.help.flatMap((slug) => {
      const article = help.find((a) => a.slug === slug);
      return article ? { href: `/${locale}/help/${slug}`, title: article.title, text: article.excerpt, note: copy.help } : [];
    }),
  ];
}

/** Blog posts and help guides on the subject of a feature or industry page. */
export default async function RelatedGuides({ locale, guides }: { locale: 'tr' | 'en'; guides?: GuideSet }) {
  if (!guides) return null;
  const rows = await loadGuides(locale, guides);
  if (rows.length === 0) return null;
  const copy = COPY[locale];
  return (
    <section aria-labelledby="guides-title" className="py-[56px] lg:py-[88px]">
      <div className="rt-container">
        <div className="rt-section-head">
          <h2 id="guides-title" className="rt-t-h2">
            {copy.title}
          </h2>
          <Link href={`/${locale}/help`} className="rt-btn rt-btn--outline">
            {copy.all}
          </Link>
        </div>
        <ul className="rt-rows rt-help-rows">
          {rows.map((row) => (
            <li key={row.href}>
              <h3>
                <Link href={row.href}>{row.title}</Link>
                <small>{row.note}</small>
              </h3>
              <p>{row.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
