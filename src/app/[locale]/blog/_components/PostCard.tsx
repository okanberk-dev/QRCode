import Image from 'next/image';
import Link from 'next/link';

export interface PostCardData {
  slug: string;
  title: string;
  description?: string;
  coverImage: string;
  date: string;
  /** ISO date for <time dateTime>, or null when the stored date can't be parsed. */
  dateIso: string | null;
  readTime: string;
}

/** Cover of a post; a post without one shows the pulse line on stone. */
export function PostCover({ src, sizes, alt = '', priority = false }: { src: string; sizes: string; alt?: string; priority?: boolean }) {
  if (!src) return <span className="rt-cover-empty" aria-hidden="true" />;
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} />;
}

/** One post in a grid: picture, title, one line of facts. The card is one link. */
export function PostCard({ locale, post, headingLevel = 2 }: { locale: 'tr' | 'en'; post: PostCardData; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Link href={`/${locale}/blog/${post.slug}`} className="rt-card rt-card--wide">
      <span className="rt-card__media">
        <PostCover src={post.coverImage} sizes="(max-width: 767px) 92vw, (max-width: 1023px) 46vw, 402px" />
      </span>
      <div className="rt-card__body">
        <Heading className="rt-card__title">{post.title}</Heading>
        {post.description ? <p className="rt-card__text line-clamp-3">{post.description}</p> : null}
        <p className="rt-byline">
          {post.dateIso ? <time dateTime={post.dateIso}>{post.date}</time> : <span>{post.date}</span>}
          <span>{post.readTime}</span>
        </p>
      </div>
    </Link>
  );
}
