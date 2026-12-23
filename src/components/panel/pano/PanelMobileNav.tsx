'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { usePathname } from 'next/navigation';
import Link from '@/components/navigation/IntentLink';
import { onBlockedLeave } from '@/components/panel/leave-blocked';
import type { RailSection } from './PanelRail';
import type { PanoNavChild, PanoNavEntry } from './PanelTopNav';

/**
 * Pano phone and tablet chrome (docs/design/DASHBOARD_DESIGN.md §7, below
 * 1024px).
 *
 * Top: brand and round actions. Bottom: the dock. The daily pages share one
 * white bar where a single black pill slides to the page you are on (the
 * phone twin of the desktop tabs); beside it sits the round "Menü" button.
 * The menu opens out of the dock as a sheet with every other page as a named
 * tile and the account at the foot, and the dock stays in reach under it.
 *
 * On wizard pages the dock steps aside for the wizard's own bar (pano.css);
 * the top row then shows the menu button, which brings the dock back with it.
 */

interface PanelMobileNavProps {
  brand: ReactNode;
  /** Round actions in the top row (search, notifications). */
  actions?: ReactNode;
  /** The daily pages (links only): the first four sit in the dock, any others open the menu. */
  tabs: PanoNavEntry[];
  /** The rest of the menu, grouped as in the desktop sidebar. */
  sections: RailSection[];
  /** Above the pages in the menu (business switcher). */
  menuTop?: ReactNode;
  /** Below the pages in the menu (account, sign out). */
  menuFoot?: ReactNode;
  labels: { open: string; close: string; dialog: string; menu: string; closeShort: string; dock: string };
}

const DOCK_TABS = 4;
/** A tap that never led anywhere gives the pill back after this long. */
const TAP_TIMEOUT_MS = 8_000;

function MenuGlyph() {
  // Two strokes that cross into a close mark while the menu is open.
  return <span className="pn-dock-glyph" aria-hidden="true" />;
}

function MenuTile({ item }: { item: PanoNavChild }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={item.active ? 'page' : undefined} className="pn-menu-tile">
      {Icon && <Icon size={20} aria-hidden="true" />}
      <span className="min-w-0 flex-1">{item.label}</span>
      {item.badge && (
        <span className="pn-menu-count" aria-label={item.badgeLabel}>
          {item.badge}
        </span>
      )}
    </Link>
  );
}

export function PanelMobileNav({ brand, actions, tabs, sections, menuTop, menuFoot, labels }: PanelMobileNavProps) {
  const pathname = usePathname();
  const pages = tabs.flatMap((entry) => (entry.type === 'link' ? [entry] : []));
  const daily = pages.slice(0, DOCK_TABS);
  const groups = [{ id: 'daily', items: pages.slice(DOCK_TABS) } as RailSection, ...sections].filter(
    (section) => section.items.length > 0,
  );
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  // The pill answers the tap itself; the page follows when it has loaded.
  const [tapped, setTapped] = useState<string | null>(null);
  const current = daily.findIndex((tab) => tab.active);
  const pending = tapped === null ? -1 : daily.findIndex((tab) => tab.href === tapped);
  const on = pending >= 0 ? pending : current;
  // Off the daily pages the pill fades where it stood, so coming back to a
  // tab slides from there instead of from the first one.
  const [rest, setRest] = useState(Math.max(on, 0));
  if (on >= 0 && on !== rest) setRest(on);

  // Every page that is not in the dock is reached through the menu.
  const inMenu = on < 0;

  useEffect(() => {
    setOpen(false);
    setTapped(null);
  }, [pathname]);

  useEffect(() => {
    if (tapped === null) return;
    const timer = window.setTimeout(() => setTapped(null), TAP_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [tapped]);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) openerRef.current?.focus({ preventScroll: true });
  }, []);

  // The question about unsaved work opens right after this: the menu has to be
  // gone by then, with the page's scrolling and the focus given back.
  useEffect(() => {
    if (!open) return;
    return onBlockedLeave(() => {
      flushSync(() => setOpen(false));
      openerRef.current?.focus({ preventScroll: true });
    });
  }, [open]);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (open) {
      close(true);
      return;
    }
    openerRef.current = event.currentTarget;
    setOpen(true);
  };

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('buaze:mobile-drawer', { detail: { open } }));
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheetRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The business list inside the menu closes itself first.
    if (!open || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key !== 'Tab' || !rootRef.current) return;
    const stops = Array.from(rootRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')).filter(
      (el) => el.getClientRects().length > 0,
    );
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === sheetRef.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  // Any page chosen in the menu closes it, also one on the same address
  // (Hesabım → Bildirimler only changes the section).
  const onMenuClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('a[href]')) setOpen(false);
  };

  const onTab = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    setTapped(href);
    setOpen(false);
  };

  return (
    <>
      <div className="pn-mobilebar-wrap lg:hidden">
        <div className="pn-mobilebar">
          {brand}
          <div className="flex items-center gap-1.5">
            {actions}
            <button type="button" className="pn-avatar-btn pn-mobilebar-menu" onClick={toggle} aria-expanded={open} aria-label={labels.open}>
              <MenuGlyph />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={rootRef}
        className="pn-dock-root lg:hidden"
        data-open={open ? 'true' : undefined}
        role={open ? 'dialog' : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? labels.dialog : undefined}
        onKeyDown={onKeyDown}
      >
        {open && (
          <>
            <div className="pn-menu-scrim" aria-hidden="true" onClick={() => close(true)} />
            <div ref={sheetRef} className="pn-menu" tabIndex={-1} onClick={onMenuClick}>
              {menuTop}
              {groups.map((section) => (
                <section key={section.id} aria-label={section.label}>
                  {section.label && (
                    <p className="pn-menu-label" aria-hidden="true">
                      {section.label}
                    </p>
                  )}
                  <div className="pn-menu-grid">
                    {section.items.map((item) => (
                      <MenuTile key={item.href} item={item} />
                    ))}
                  </div>
                </section>
              ))}
              {menuFoot && <div className="pn-menu-foot">{menuFoot}</div>}
            </div>
          </>
        )}

        <div className="pn-dock">
          {daily.length > 0 && (
            <nav
              className="pn-dock-bar"
              aria-label={labels.dock}
              data-on={on >= 0 ? 'true' : undefined}
              style={{ '--n': daily.length, '--i': rest } as CSSProperties}
            >
              <span className="pn-dock-pill" aria-hidden="true" />
              {daily.map((tab, index) => {
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={tab.active ? 'page' : undefined}
                    data-on={index === on ? 'true' : undefined}
                    className="pn-dock-tab"
                    onClick={(event) => onTab(event, tab.href)}
                  >
                    <span className="pn-dock-icon" aria-hidden="true">
                      {Icon ? <Icon size={20} /> : tab.label.charAt(0)}
                      {tab.badge && <span className="pn-dock-count">{tab.badge}</span>}
                    </span>
                    <span className="pn-dock-name">{tab.shortLabel ?? tab.label}</span>
                    {tab.badge && tab.badgeLabel && <span className="sr-only">{tab.badgeLabel}</span>}
                  </Link>
                );
              })}
            </nav>
          )}
          <button
            type="button"
            className="pn-dock-menu"
            data-here={inMenu ? 'true' : undefined}
            onClick={toggle}
            aria-expanded={open}
            aria-label={open ? labels.close : labels.open}
          >
            <MenuGlyph />
            <span className="pn-dock-name" aria-hidden="true">
              {open ? labels.closeShort : labels.menu}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}

export default PanelMobileNav;
