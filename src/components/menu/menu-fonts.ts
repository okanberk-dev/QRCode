import { Instrument_Serif } from 'next/font/google';

// OFL fonts for restaurant menus (customers' content). Clash Display (ITF
// licence) must never be offered here — CLAUDE.md §11. Files download only
// when a menu actually uses the family (preload: false); latin-ext covers
// Turkish ğ/ş/İ. next/font needs literal options: no spreads, no variables.
// Inter (menu body) comes from src/components/root/fonts.ts.
//
// When a new design needs another family, add it here (OFL only) and to
// MENU_FONT_VARIABLES; the design's stack references its variable.

const instrumentSerif = Instrument_Serif({
  subsets: ['latin', 'latin-ext'], weight: '400', style: ['normal', 'italic'],
  display: 'swap', preload: false, variable: '--font-m-instrument',
});

/** Class names that define the `--font-m-*` variables (scope root + Studio samples). */
export const MENU_FONT_VARIABLES = `${instrumentSerif.variable}`;
