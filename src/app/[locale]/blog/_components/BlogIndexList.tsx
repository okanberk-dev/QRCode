'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PostCard, PostCover, type PostCardData } from './PostCard';

export interface BlogCard extends PostCardData {
  id: string;
  description: string;
  /** Filter keys this post belongs to (derived from its tags on the server). */
  categories: string[];
}

interface Props {
  locale: 'tr' | 'en';
  posts: BlogCard[];
  /** Only categories that have at least one post; hidden when fewer than two. */
  filters: Array<{ key: string; label: string }>;
  labels: {
    all: string;
    filterGroup: string;
    results: string;
  };
}

/**
 * Blog index list with a client-side category filter. The server renders
 * every post (filter "all"), so the page stays statically generated and the
 * full list is in the HTML for crawlers; picking a category only hides cards.
 * An old `?cat=` link still opens with that category selected.
 */
export default function BlogIndexList({ locale, posts, filters, labels }: Props) {
  const [active, setActive] = useState<string>('all');
  const showFilters = filters.length >= 2;

  useEffect(() => {
    if (!showFilters) return;
    const cat = new URLSearchParams(window.location.search).get('cat');
    if (cat && filters.some((f) => f.key === cat)) setActive(cat);
  }, [filters, showFilters]);

  const visible = useMemo(
    () => (active === 'all' ? posts : posts.filter((p) => p.categories.includes(active))),
    [active, posts],
  );

  const select = (key: string) => {
    setActive(key);
    const url = new URL(window.location.href);
    if (key === 'all') url.searchParams.delete('cat');
    else url.searchParams.set('cat', key);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  };

  const featured = visible[0];
  const rest = visible.slice(1);

  return (
    <div className="rt-container">
      {showFilters ? (
        <>
          <div role="group" aria-label={labels.filterGroup} className="rt-segmented">
            {[{ key: 'all', label: labels.all }, ...filters].map((f) => (
              <button key={f.key} type="button" aria-pressed={active === f.key} onClick={() => select(f.key)}>
                {f.label}
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            {labels.results.replace('{n}', String(visible.length))}
          </p>
        </>
      ) : null}

      {featured ? (
        <Link href={`/${locale}/blog/${featured.slug}`} className="rt-card rt-lead-post">
          <span className="rt-card__media">
            <PostCover src={featured.coverImage} sizes="(max-width: 1023px) 92vw, 720px" priority />
          </span>
          <div className="rt-card__body">
            <h2 className="rt-card__title rt-t-h2">{featured.title}</h2>
            {featured.description ? <p className="rt-t-lead">{featured.description}</p> : null}
            <p className="rt-byline">
              {featured.dateIso ? <time dateTime={featured.dateIso}>{featured.date}</time> : <span>{featured.date}</span>}
              <span>{featured.readTime}</span>
            </p>
          </div>
        </Link>
      ) : null}

      {rest.length > 0 ? (
        <ul className="rt-cards rt-cards--3 rt-cards--stack rt-post-grid">
          {rest.map((p) => (
            <li key={p.id}>
              <PostCard locale={locale} post={p} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
