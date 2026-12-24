// Colours of a business's customer pages as CSS variables (CLAUDE.md §61):
// the theme and the card colour the owner picked, read by customer.css
// (--cp-*) and by the header band. Pure and client-safe.
import type { CSSProperties } from 'react';
import { portalPalette, type LoyaltyPortal } from '@/lib/loyalty-portal';

export function portalStyle(portal: Pick<LoyaltyPortal, 'theme'>, accentColor: string | null): CSSProperties {
  const p = portalPalette(portal.theme, accentColor);
  return {
    ['--p-bg' as string]: p.bg,
    ['--p-surface' as string]: p.surface,
    ['--p-border' as string]: p.border,
    ['--p-text' as string]: p.text,
    ['--p-muted' as string]: p.muted,
    // Red words on the page: the usual red is too dark on a dark one.
    ['--p-red' as string]: portal.theme === 'dark' ? '#ff8a80' : '#c2261a',
    ['--p-accent' as string]: p.accent,
    ['--p-on-accent' as string]: p.onAccent,
    ['--p-band' as string]: p.band,
    ['--p-on-band' as string]: p.onBand,
    colorScheme: portal.theme === 'dark' ? 'dark' : 'light',
  };
}
