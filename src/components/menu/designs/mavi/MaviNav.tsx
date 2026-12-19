'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

/** Minimum visible margin around the followed link. */
const NAV_FADE = 24;

/**
 * Sticky category line on paper: lower-case names spread across the width.
 * The current category is the pale one (aria-current says so to screen
 * readers), the others are in the design colour. The current link is kept
 * in view by scrolling the nav's own row only.
 *
 * `overlay` (full-screen opening): the opening already lists the categories
 * along its bottom edge, so the line sits over that edge (negative margin)
 * and stays hidden until the opening's index has scrolled away — the same
 * names never show twice.
 */
export default function MaviNav({
  categories, activeId, label, overlay, onJump,
}: {
  categories: { id: string; name: string }[];
  activeId: string | null;
  label: string;
  overlay: boolean;
  onJump: (e: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(!overlay);

  useEffect(() => {
    if (!overlay) {
      setRevealed(true);
      return;
    }
    const nav = navRef.current;
    const index = nav?.closest('[data-menu-root]')?.querySelector<HTMLElement>('[data-mv-index]');
    if (!nav || !index || typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      // Gone above the line (scrolled past), not below the fold.
      setRevealed(!e.isIntersecting && e.boundingClientRect.top < nav.getBoundingClientRect().top + 1);
    }, { threshold: 0 });
    io.observe(index);
    return () => io.disconnect();
  }, [overlay]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !activeId) return;
    const link = scroller.querySelector<HTMLElement>(`[data-nav-id="${CSS.escape(activeId)}"]`);
    if (!link) return;
    const left = link.offsetLeft;
    const right = left + link.offsetWidth;
    const viewLeft = scroller.scrollLeft;
    const viewRight = viewLeft + scroller.clientWidth;
    if (left >= viewLeft + NAV_FADE - 1 && right <= viewRight - NAV_FADE + 1) return;
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ left: Math.max(0, left - NAV_FADE), behavior: reduced ? 'auto' : 'smooth' });
  }, [activeId]);

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className={`mv-nav sticky top-0 z-30 h-(--m-nav-h) bg-(--m-bg) transition-[opacity,visibility] duration-300 ${
        overlay ? '-mt-(--m-nav-h)' : ''
      } ${revealed ? '' : 'pointer-events-none invisible opacity-0'}`}
    >
      <div ref={scrollerRef} className="no-scrollbar mv-nav-fade h-full overflow-x-auto overflow-y-hidden">
        <div className="flex h-full w-max min-w-full items-center gap-7 px-5 @3xl/menu:justify-between @3xl/menu:gap-10 @3xl/menu:px-8">
          {categories.map((c) => {
            const active = c.id === activeId;
            return (
              <a
                key={c.id}
                href={`#cat-${c.id}`}
                data-nav-id={c.id}
                aria-current={active ? 'true' : undefined}
                onClick={(e) => onJump(e, c.id)}
                className={`mv-case relative inline-flex h-full shrink-0 items-center text-[16px] leading-5 whitespace-nowrap transition-colors duration-300 focus-visible:outline-2 focus-visible:-outline-offset-8 focus-visible:outline-(--m-focus) @3xl/menu:text-[19px] ${
                  active ? 'text-(--m-pale)' : 'text-(--m-ink) hover:text-(--m-pale)'
                }`}
              >
                {c.name}
              </a>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
