// Public menu — colour maths shared by every design (src/lib/menu-designs/*).
//
// Owners pick any accent colour (swatches, a custom hex or the design's own).
// A design never writes the raw colour as small text: it derives its roles
// (text on paper, text on the colour fill, hairlines) with the helpers below,
// each checked against WCAG AA. Pure and deterministic (no Date, randomness
// or locale calls), so the server render and hydration agree.

import { contrastRatio, normaliseHex } from '@/lib/qr-colors';

export const ON_DARK = '#141210';
export const WHITE = '#FFFFFF';
export const BLACK = '#000000';

/** WCAG AA, normal text. */
export const TEXT_MIN = 4.5;
/** WCAG AA, non-text UI (and large text). */
export const UI_MIN = 3;

/** Steps used by `ensureAll` (i / STEPS). */
const STEPS = 50;

export type MenuScheme = 'light' | 'dark';

function rgb(hex: string): [number, number, number] {
  const n = normaliseHex(hex) ?? BLACK;
  return [parseInt(n.slice(1, 3), 16), parseInt(n.slice(3, 5), 16), parseInt(n.slice(5, 7), 16)];
}

function hex2(v: number): string {
  return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
}

/** Per-channel sRGB lerp a → b (t = 0 → a, t = 1 → b), rounded, uppercase `#RRGGBB`. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = rgb(a);
  const [br, bg, bb] = rgb(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${hex2(ar + (br - ar) * k)}${hex2(ag + (bg - ag) * k)}${hex2(ab + (bb - ab) * k)}`;
}

/** WCAG relative luminance (same formula as qr-colors.ts). */
export function luminance(hex: string): number {
  const ch = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const [r, g, b] = rgb(hex);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

/** WCAG contrast of two colours, order-independent. */
export function contrast(a: string, b: string): number {
  return contrastRatio(a, b);
}

function minContrast(fg: string, refs: readonly string[]): number {
  let min = Infinity;
  for (const ref of refs) min = Math.min(min, contrastRatio(fg, ref));
  return min;
}

/**
 * The first blend of `fg` towards `toward` (in 1/50 steps) that reaches `min`
 * against EVERY reference colour. Step 50 is `toward` itself, so the function
 * is total when `toward` is the extreme opposite of the references.
 */
export function ensureAll(
  fg: string,
  refs: readonly string[],
  min: number,
  toward: string,
): { color: string; adjusted: boolean } {
  const start = normaliseHex(fg) ?? BLACK;
  for (let i = 0; i <= STEPS; i += 1) {
    const color = mixHex(start, toward, i / STEPS);
    if (minContrast(color, refs) >= min) return { color, adjusted: i > 0 };
  }
  return { color: mixHex(start, toward, 1), adjusted: true };
}

/** Ink or white, whichever contrasts more with `fill` (ties → ink). */
export function readableOn(fill: string): string {
  return contrastRatio(ON_DARK, fill) >= contrastRatio(WHITE, fill) ? ON_DARK : WHITE;
}
