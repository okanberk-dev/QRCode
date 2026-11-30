import Link from 'next/link';
import type { BlogFigureKey } from '@/lib/blog-figures';
import { ProductScene, type SceneSample } from './ProductScene';
import { SCENE_COPY, type SceneLang } from './scene-copy';

export interface ShowcaseItem {
  figure: BlogFigureKey;
  sample?: SceneSample;
  /** Optional link under the text (e.g. the feature page). */
  href?: string;
  linkLabel?: string;
}

/**
 * Rows of "text + animated product scene" for marketing pages. The text is
 * the scene's own copy (SCENE_COPY), so the page and the blog caption never
 * disagree. Rows alternate sides on desktop and stack on phones.
 */
export function SceneShowcase({
  lang,
  items,
  tone = 'light',
}: {
  lang: SceneLang;
  items: readonly ShowcaseItem[];
  tone?: 'light' | 'dark';
}) {
  const numbered = items.length > 1;
  return (
    <div className={`bf-showcase${tone === 'dark' ? ' bf-showcase--dark' : ''}`}>
      {items.map((item, index) => {
        const text = SCENE_COPY[item.figure][lang];
        return (
          <div
            key={`${item.figure}-${index}`}
            className={`bf-showcase__row${index % 2 === 1 ? ' bf-showcase__row--flip' : ''}`}
          >
            <div className="bf-showcase__text">
              {numbered ? <p className="bf-showcase__num">{String(index + 1).padStart(2, '0')}</p> : null}
              <h3 className="bf-showcase__title">{text.title}</h3>
              <p className="bf-showcase__body">{text.body}</p>
              {item.href && item.linkLabel ? (
                <Link className="rt-link-arrow" href={item.href}>
                  {item.linkLabel}
                </Link>
              ) : null}
            </div>
            <ProductScene figure={item.figure} lang={lang} sample={item.sample} />
          </div>
        );
      })}
    </div>
  );
}
