'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import Link from '@/components/navigation/IntentLink';
import type { PanoNavLink } from './nav-types';

/**
 * Pano top row (docs/design/DASHBOARD_DESIGN.md §5.1): the daily pages as white
 * pills, search and the bell on the right. Only drawn while the side menu is
 * folded (pano.css); the open menu carries all of it. One black pill slides to
 * the page you are on.
 */
interface PanelTopNavProps {
  tabs: PanoNavLink[];
  actions: ReactNode;
  ariaLabel: string;
}

export function PanelTopNav({ tabs, actions, ariaLabel }: PanelTopNavProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const activeHref = tabs.find((tab) => tab.active)?.href;

  useLayoutEffect(() => {
    const nav = navRef.current;
    const track = trackRef.current;
    if (!nav || !track) return;
    let first = nav.dataset.pill !== 'on';

    const measure = () => {
      const active = track.querySelector<HTMLElement>('.pn-nav-item[data-active="true"]');
      if (!active || active.getClientRects().length === 0) {
        nav.dataset.pill = 'off';
        return;
      }
      if (first) nav.dataset.pillInstant = 'true';
      nav.style.setProperty('--pn-pill-x', `${active.offsetLeft}px`);
      nav.style.setProperty('--pn-pill-w', `${active.offsetWidth}px`);
      nav.dataset.pill = 'on';
      if (first) {
        first = false;
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            delete nav.dataset.pillInstant;
          });
        });
      }
    };

    measure();
    // Tab widths change when the web font arrives, and the row comes and goes
    // with the side menu.
    const observer = new ResizeObserver(() => {
      nav.dataset.pillInstant = 'true';
      measure();
      requestAnimationFrame(() => {
        delete nav.dataset.pillInstant;
      });
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [activeHref]);

  return (
    <header className="pn-topbar hidden lg:flex">
      <nav ref={navRef} aria-label={ariaLabel} className="pn-nav">
        <div ref={trackRef} className="pn-nav-track">
          <span aria-hidden="true" className="pn-nav-pill" />
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
              data-active={tab.active ? 'true' : undefined}
              className="pn-nav-item"
            >
              <span className="pn-nav-label">{tab.label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <div className="pn-topbar-actions">{actions}</div>
    </header>
  );
}

export default PanelTopNav;
