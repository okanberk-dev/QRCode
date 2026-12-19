'use client';

import { useCallback, type MouseEvent } from 'react';
import { scrollSectionIntoView } from './nav-jump';

/**
 * Click handler for any `a[href="#cat-<id>"]` link (sticky nav, opening
 * index). Links keep their href (no-JS still jumps), but a click scrolls only
 * the section's own scroll container: a native fragment jump — like
 * scrollIntoView — would also scroll every ancestor (the Studio page, its
 * panels) and push a history entry per tap. The public page mirrors the
 * section in the URL hash with replaceState (shareable, Back still leaves the
 * menu); previews never touch the URL.
 */
export function useCategoryJump(onSelect: (id: string) => void, syncHash: boolean) {
  return useCallback(
    (e: MouseEvent<HTMLAnchorElement>, id: string) => {
      // New tab / window: leave it to the browser.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const section = e.currentTarget
        .closest('[data-menu-root]')
        ?.querySelector<HTMLElement>(`[data-cat-id="${CSS.escape(id)}"]`);
      onSelect(id);
      if (!section) return; // fall back to the native jump
      e.preventDefault();
      scrollSectionIntoView(section);
      // Keyboard activation (detail 0): move focus into the section like a
      // fragment jump would, so Tab continues with its items.
      if (e.detail === 0) section.focus({ preventScroll: true });
      if (syncHash) {
        const url = `${window.location.pathname}${window.location.search}#cat-${id}`;
        window.history.replaceState(window.history.state, '', url);
      }
    },
    [onSelect, syncHash],
  );
}
