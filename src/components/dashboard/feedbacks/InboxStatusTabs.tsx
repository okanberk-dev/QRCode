'use client';

import { useEffect, useRef, type KeyboardEvent } from 'react';

/**
 * Status tabs of the review inboxes (owner + admin). They look like `Tabs`
 * (components/ui: a soft track, the chosen part white) and add what an inbox
 * needs: a count that is left out while it is not known to be exact (never a
 * 0 placeholder), a tooltip and the list they control.
 *
 * Keyboard: ArrowLeft/Right/Home/End move AND select (same contract as the
 * `<Tabs>` primitive), roving `tabIndex`. If `active` matches no tab (e.g. a
 * legacy deep-link tab), the first tab stays in the tab order.
 */

export interface InboxTab {
  id: string;
  label: string;
  /** Exact count, or null/undefined to leave it out. */
  count?: number | null;
  /** Tooltip, e.g. "1–3 yıldız" on the low-rating tab. */
  title?: string;
  /** `danger` writes the count in red while it is above 0. */
  tone?: 'default' | 'danger';
}

interface InboxStatusTabsProps {
  tabs: InboxTab[];
  active: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  /** id of the element the tabs filter (`aria-controls`). */
  controlsId?: string;
  className?: string;
}

export function InboxStatusTabs({
  tabs,
  active,
  onChange,
  ariaLabel,
  controlsId,
  className = '',
}: InboxStatusTabsProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeIndex = tabs.findIndex((t) => t.id === active);
  const focusableIndex = activeIndex === -1 ? 0 : activeIndex;

  // On a phone the strip is wider than the screen: it opens on the chosen tab.
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = stripRef.current;
    const tab = refs.current[active];
    if (!strip || !tab || strip.scrollWidth <= strip.clientWidth) return;
    const [on, box] = [tab.getBoundingClientRect(), strip.getBoundingClientRect()];
    strip.scrollTo({ left: strip.scrollLeft + on.left - box.left - (box.width - on.width) / 2 });
  }, [active]);

  const move = (index: number) => {
    const next = tabs[index];
    if (!next) return;
    onChange(next.id);
    refs.current[next.id]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      move((index + 1) % tabs.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      move((index - 1 + tabs.length) % tabs.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      move(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      move(tabs.length - 1);
    }
  };

  return (
    <div
      ref={stripRef}
      role="tablist"
      aria-label={ariaLabel}
      aria-orientation="horizontal"
      className={`bz-tabs ${className}`}
    >
      {tabs.map((tab, index) => {
        const selected = tab.id === active;
        const danger = tab.tone === 'danger' && !selected && (tab.count ?? 0) > 0;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={controlsId}
            tabIndex={index === focusableIndex ? 0 : -1}
            title={tab.title}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className="bz-tab"
          >
            {tab.label}
            {typeof tab.count === 'number' && (
              <span className={`pn-tab-count ${danger ? '!text-pn-negative' : ''}`}>{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default InboxStatusTabs;
