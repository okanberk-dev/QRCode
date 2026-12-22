import Link from 'next/link';
import BlogCopyLinkButton from '@/components/marketing/BlogCopyLinkButton';
import { Breadcrumbs, ClosingPanel, SitePhoto } from '@/components/marketing/ritim/blocks';
import { siteImageBySrc } from '@/components/marketing/ritim/media';
import { ProductScene } from '@/components/product-scenes/ProductScene';
import { splitFigureContent } from '@/lib/blog-figures';
import { TRIAL_FACTS } from '@/lib/company-constants';
import type { FeatureCatalogEntry } from '../../features/_components/feature-catalog';
import { isTeamAuthor } from '../_lib/author';
import NewsletterBanner from './NewsletterBanner';
import { PostCard, PostCover, type PostCardData } from './PostCard';

// Brand SVGs — lucide-react dropped Twitter/Linkedin/Whatsapp icons; inline
// glyph paths keep the share row dependency-free and recolour via currentColor.
const SHARE_ICONS = {
  twitter: (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden>
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.95v5.66H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.11 2.06 2.06 0 0 1 0 4.11zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z" />
    </svg>
  ),
  whatsapp: (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.966-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.198-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.247-.694.247-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  ),
};

export interface BlogPostViewProps {
  lang: 'tr' | 'en';
  post: {
    title: string;
    description: string;
    readTime: string;
    date: string;
    /** Set when the text changed after it was published. */
    updatedIso: string | null;
    updatedLabel: string | null;
    coverImage: string;
    pullQuote: string | null;
  };
  publishedIso: string | null;
  author: string;
  authorRole: string | null;
  authorBio: string | null;
  pullQuoteAuthor: string;
  /** Sanitized article HTML with h2 anchors. */
  content: string;
  tocItems: Array<{ text: string; id: string }>;
  tags: string[];
  postUrl: string;
  ctaTitle: string;
  ctaSubtitle: string;
  ctaButtonLabel: string;
  relatedPosts: PostCardData[];
  /** The product page this post belongs to. */
  feature: FeatureCatalogEntry;
}

const COPY = {
  tr: {
    toc: 'Bu yazıda',
    updated: 'Güncelleme:',
    share: 'Paylaşın',
    x: 'X’te paylaş',
    linkedin: 'LinkedIn’de paylaş',
    whatsapp: 'WhatsApp’ta paylaş',
    tags: 'Konular',
    product: 'Buaze’de bu konu',
    related: 'İlgili yazılar',
    all: 'Tüm yazılar',
  },
  en: {
    toc: 'In this article',
    updated: 'Updated',
    share: 'Share',
    x: 'Share on X',
    linkedin: 'Share on LinkedIn',
    whatsapp: 'Share on WhatsApp',
    tags: 'Topics',
    product: 'This topic in Buaze',
    related: 'Related posts',
    all: 'All posts',
  },
} as const;

/**
 * Presentational blog post body (everything inside <main>). The page loads
 * and prepares the data; keeping the markup here lets it render without a
 * database (e.g. for visual checks).
 *
 * Title and summary first, then the cover, then the article next to a sticky
 * table of contents; the product page of the topic, related posts and the
 * newsletter follow.
 */
export default function BlogPostView({
  lang,
  post,
  publishedIso,
  author,
  authorRole,
  authorBio,
  pullQuoteAuthor,
  content,
  tocItems,
  tags,
  postUrl,
  ctaTitle,
  ctaSubtitle,
  ctaButtonLabel,
  relatedPosts,
  feature,
}: BlogPostViewProps) {
  const copy = COPY[lang];
  const base = `/${lang}`;
  const segments = splitFigureContent(content);
  const figureNumbers = new Map<number, number>();
  segments.forEach((segment, index) => {
    if (segment.kind === 'figure') figureNumbers.set(index, figureNumbers.size + 1);
  });
  const shareText = encodeURIComponent(post.title);
  const shareUrl = encodeURIComponent(postUrl);
  const cover = siteImageBySrc(post.coverImage, lang);

  const toc = (
    <ol>
      {tocItems.map((item, index) => (
        <li key={`${item.id}-${index}`}>
          <a href={`#${item.id}`}>{item.text}</a>
        </li>
      ))}
    </ol>
  );
  const share = (
    <div className="rt-share">
      <span>{copy.share}</span>
      <a
        href={`https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={copy.x}
      >
        {SHARE_ICONS.twitter}
      </a>
      <a
        href={`https://www.linkedin.com/sharing/share-offsite/?url=${shareUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={copy.linkedin}
      >
        {SHARE_ICONS.linkedin}
      </a>
      <a
        href={`https://api.whatsapp.com/send?text=${shareText}%20${shareUrl}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={copy.whatsapp}
      >
        {SHARE_ICONS.whatsapp}
      </a>
      <BlogCopyLinkButton url={postUrl} locale={lang} />
    </div>
  );

  return (
    <>
      <article aria-labelledby="post-title">
        <div className="rt-container">
          <Breadcrumbs locale={lang} items={[{ label: 'Blog', href: `${base}/blog` }]} />
          <header className="rt-post-head">
            <h1 id="post-title" className="rt-t-h1 rt-page-head__title">
              {post.title}
            </h1>
            <p className="rt-t-lead">{post.description}</p>
            <p className="rt-byline">
              {isTeamAuthor(author) ? (
                <Link href={`${base}/about`} className="rt-link">
                  {author}
                </Link>
              ) : (
                <span>{authorRole ? `${author}, ${authorRole}` : author}</span>
              )}
              {publishedIso ? <time dateTime={publishedIso}>{post.date}</time> : <span>{post.date}</span>}
              {post.updatedIso ? (
                <span>
                  {copy.updated} <time dateTime={post.updatedIso}>{post.updatedLabel}</time>
                </span>
              ) : null}
              <span>{post.readTime}</span>
            </p>
          </header>
          {post.coverImage ? (
            <figure className="rt-photo rt-post-cover">
              <PostCover src={post.coverImage} alt={cover?.alt ?? ''} sizes="(max-width: 1320px) 100vw, 1256px" priority />
            </figure>
          ) : null}

          <div className="rt-article">
            <aside className="rt-article__aside">
              {tocItems.length > 1 ? (
                <nav aria-label={copy.toc} className="rt-toc">
                  <p>{copy.toc}</p>
                  {toc}
                </nav>
              ) : null}
              {share}
            </aside>

            <div className="rt-article__body">
              {tocItems.length > 1 ? (
                <details className="rt-toc rt-toc--mobile">
                  <summary>{copy.toc}</summary>
                  {toc}
                </details>
              ) : null}

              {/* Figures sit between the text chunks, outside .rt-prose, so the
                  article typography never reaches their markup. */}
              <div id="article-body">
                {segments.map((segment, index) =>
                  segment.kind === 'figure' ? (
                    <ProductScene
                      key={`figure-${index}`}
                      figure={segment.figure}
                      lang={lang}
                      number={figureNumbers.get(index) ?? 1}
                    />
                  ) : (
                    <div
                      key={`html-${index}`}
                      className="rt-prose"
                      dangerouslySetInnerHTML={{ __html: segment.html }}
                    />
                  ),
                )}
              </div>

              {post.pullQuote ? (
                <figure className="rt-pullquote">
                  <blockquote>{post.pullQuote}</blockquote>
                  {isTeamAuthor(pullQuoteAuthor) ? null : <figcaption>{pullQuoteAuthor}</figcaption>}
                </figure>
              ) : null}

              {authorBio ? <p className="rt-byline mt-10">{authorBio}</p> : null}

              {tags.length > 0 ? (
                <p className="rt-byline mt-12">
                  {copy.tags}: {tags.join(', ')}
                </p>
              ) : null}
              <div className="mt-6 lg:hidden">{share}</div>

              <Link href={`${base}${feature.path}`} className="rt-product-note">
                <span className="rt-product-note__img">
                  <SitePhoto name={feature.photo} locale={lang} decorative sizes="(max-width: 767px) 92vw, 260px" />
                </span>
                <span className="rt-product-note__text">
                  <small>{copy.product}</small>
                  <strong>{feature.name[lang]}</strong>
                  <span>{feature.short[lang]}</span>
                  <span className="rt-link-arrow">{feature.linkLabel[lang]}</span>
                </span>
              </Link>
            </div>
          </div>
        </div>
      </article>

      {relatedPosts.length > 0 ? (
        <section aria-labelledby="related-title" className="rt-container pb-[72px] lg:pb-[112px]">
          <div className="rt-section-head">
            <h2 id="related-title" className="rt-t-h2">
              {copy.related}
            </h2>
            <Link href={`${base}/blog`} className="rt-link-arrow">
              {copy.all}
            </Link>
          </div>
          <ul className="rt-cards rt-cards--3 rt-cards--stack">
            {relatedPosts.map((related) => (
              <li key={related.slug}>
                <PostCard locale={lang} post={related} headingLevel={3} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <NewsletterBanner locale={lang} />

      <div className="h-[72px] lg:h-[112px]" />
      <ClosingPanel id="post-cta-title" locale={lang} title={ctaTitle} lead={ctaSubtitle} facts={TRIAL_FACTS[lang]}>
        <Link href={`${base}/auth/register`} rel="nofollow" className="rt-btn rt-btn--primary">
          {ctaButtonLabel}
        </Link>
      </ClosingPanel>
    </>
  );
}
