'use client';

import './mavi.css';
import type { MenuDocumentProps } from '../../shared/types';
import { useCategoryJump } from '../../shared/useCategoryJump';
import MaviFooter from './MaviFooter';
import MaviHero from './MaviHero';
import MaviNav from './MaviNav';
import MaviSection from './MaviSection';

/** The "Mavi" menu: opening, sticky category line, categories, footer wordmark. */
export default function MaviDocument({ ctx, sections, activeId, onNavSelect }: MenuDocumentProps) {
  const { copy } = ctx;
  const jump = useCategoryJump(onNavSelect, !ctx.preview);

  return (
    <>
      <a
        href="#menu-main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-40 focus:rounded-full focus:bg-(--m-bg) focus:px-4 focus:py-2.5 focus:text-[14px] focus:font-semibold focus:text-(--m-ink) focus:shadow-lg focus:outline-2 focus:outline-(--m-focus)"
      >
        {copy.skip}
      </a>
      <MaviHero ctx={ctx} sections={sections} onJump={jump} />
      {sections.length === 0 ? (
        <div className="px-5 pt-16 pb-6 @3xl/menu:px-8">
          <h2 className="mv-title mv-case">{copy.emptyTitle}</h2>
          <p className="mt-3 max-w-[40ch] text-[15px] leading-[22px] text-(--m-muted)">{copy.emptyBody}</p>
        </div>
      ) : (
        <>
          {sections.length >= 2 && (
            <MaviNav
              categories={sections.map((s) => ({ id: s.category.id, name: s.category.name }))}
              activeId={activeId}
              label={copy.navLabel}
              overlay={ctx.d.options.hero !== 'compact'}
              onJump={jump}
            />
          )}
          <main id="menu-main" tabIndex={-1} className="flex flex-col gap-16 pt-10 outline-none @3xl/menu:gap-24 @3xl/menu:pt-14">
            {sections.map((section) => (
              <MaviSection key={section.category.id} ctx={ctx} section={section} />
            ))}
          </main>
        </>
      )}
      <MaviFooter ctx={ctx} />
    </>
  );
}
