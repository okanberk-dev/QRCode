'use client';

import { useSyncExternalStore, type ReactNode } from 'react';

/**
 * Whether the side menu is open (names visible) or folded to icons: the person's own
 * choice on this device, otherwise open from 1440px. The open menu carries search and
 * notifications itself, so the top row is only there while it is folded.
 */

const STORAGE_KEY = 'buaze:panel:sidebar';
const WIDE = '(min-width: 1440px)';
const DESKTOP = '(min-width: 1024px)';

export type MenuChoice = 'open' | 'folded' | null;
type Shown = 'open' | 'folded' | 'phone';

/** `undefined`: not read from this device yet. */
let choice: MenuChoice | undefined;
const listeners = new Set<() => void>();

function readChoice(): MenuChoice {
  if (choice === undefined) {
    try {
      const kept = window.localStorage.getItem(STORAGE_KEY);
      choice = kept === 'open' || kept === 'folded' ? kept : null;
    } catch {
      choice = null;
    }
  }
  return choice;
}

function readShown(): Shown {
  if (!window.matchMedia(DESKTOP).matches) return 'phone';
  return readChoice() ?? (window.matchMedia(WIDE).matches ? 'open' : 'folded');
}

function subscribe(listener: () => void): () => void {
  const media = [WIDE, DESKTOP].map((query) => window.matchMedia(query));
  listeners.add(listener);
  media.forEach((query) => query.addEventListener('change', listener));
  return () => {
    listeners.delete(listener);
    media.forEach((query) => query.removeEventListener('change', listener));
  };
}

/** The remembered choice; null follows the screen width (and is what the server draws). */
export function useMenuChoice(): MenuChoice {
  return useSyncExternalStore(subscribe, readChoice, () => null);
}

export function toggleMenu(): void {
  choice = readShown() === 'folded' ? 'open' : 'folded';
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the choice lasts until the page is left.
  }
  listeners.forEach((listener) => listener());
}

/**
 * Draws its children in one of the three layouts only, so something that loads data (the
 * bell) runs once although it has a place in each. The server does not know the screen.
 */
export function ShownWith({ menu, children, fallback = null }: { menu: Shown; children: ReactNode; fallback?: ReactNode }): ReactNode {
  const shown = useSyncExternalStore<Shown | null>(subscribe, readShown, () => null);
  return shown === menu ? children : fallback;
}
