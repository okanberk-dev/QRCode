'use client';

import type { MouseEvent } from 'react';
import { menuEyebrow } from '../../menu-labels';
import type { MenuRenderContext, MenuSectionData } from '../../shared/types';
import { MaviPhoto, wordmarkClass } from './MaviBits';

/**
 * The opening: the design colour, a top line (tagline or sector on the left,
 * "İletişim" on the right), the business name as a large wordmark (or the
 * logo), the cover photo, and — on "Tam ekran" — the category index along
 * the bottom edge, like the cover of a printed menu.
 */
export default function MaviHero({
  ctx, sections, onJump,
}: {
  ctx: MenuRenderContext;
  sections: MenuSectionData[];
  onJump: (e: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const { d, restaurant, copy } = ctx;
  const full = d.options.hero !== 'compact';
  const topLeft = d.tagline ?? menuEyebrow(restaurant.category);
  const phone = restaurant.phone?.trim() || null;
  const showLogo = d.options.brand === 'logo' && Boolean(restaurant.menuLogoUrl);
  const cover = restaurant.menuCoverUrl ?? null;

  return (
    <header
      className={`mv-hero relative flex flex-col bg-(--m-fill) text-(--m-on-fill) ${
        full ? 'min-h-[clamp(520px,160cqi,860px)]' : 'pb-8'
      }`}
    >
      <div className="mv-rise flex items-start justify-between gap-6 px-5 pt-5 text-[14px] leading-5 @3xl/menu:px-8 @3xl/menu:pt-7 @3xl/menu:text-[17px] @3xl/menu:leading-6">
        <p className="mv-case max-w-[62%]">{topLeft}</p>
        {phone && (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
            className="mv-case -m-2 p-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-current"
          >
            {copy.contact}
          </a>
        )}
      </div>

      <div
        className={`mv-rise mv-rise--2 px-4 text-center ${
          full && !cover ? 'flex flex-1 flex-col items-center justify-center pb-[6cqi]' : full ? 'pt-[9cqi] @3xl/menu:pt-10' : 'pt-7 @3xl/menu:pt-10'
        }`}
      >
        {showLogo ? (
          <>
            <h1 className="sr-only">{restaurant.name}</h1>
            <span className="inline-flex max-w-[64%] items-center justify-center rounded-[22px] bg-(--m-bg) p-3">
              <img
                src={restaurant.menuLogoUrl ?? undefined}
                alt=""
                decoding="async"
                className="max-h-[28cqi] max-w-full object-contain @3xl/menu:max-h-[200px]"
              />
            </span>
          </>
        ) : (
          <h1 className={`mv-word mv-case mx-auto max-w-full [text-wrap:balance] break-words ${wordmarkClass(restaurant.name, 'hero')}`}>
            {restaurant.name}
          </h1>
        )}
      </div>

      {cover ? (
        <div
          className={`mv-rise mv-rise--3 ${
            full ? 'flex flex-1 items-center justify-center py-[8cqi] @3xl/menu:py-12' : 'mt-7'
          }`}
        >
          <MaviPhoto
            src={cover}
            tone={d.options.photos}
            eager
            className="relative mx-auto aspect-[4/3] w-[min(76%,560px)] rounded-[4px]"
          />
        </div>
      ) : null}

      {full && sections.length > 0 && (
        <nav data-mv-index="" aria-label={copy.menu} className="mv-rise mv-rise--3 mt-auto px-5 pt-4 pb-6 @3xl/menu:px-8 @3xl/menu:pb-8">
          <ul className="flex flex-wrap justify-between gap-x-7 gap-y-2.5 text-[16px] leading-6 @3xl/menu:text-[20px] @3xl/menu:leading-7">
            {sections.map(({ category }) => (
              <li key={category.id}>
                <a
                  href={`#cat-${category.id}`}
                  onClick={(e) => onJump(e, category.id)}
                  className="mv-case -mx-1 inline-block px-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-current"
                >
                  {category.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
