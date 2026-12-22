/**
 * Text colour for a business initial on the owner's own brand colour.
 *
 * The initial is large and decorative (the name is written next to it), so
 * white is used whenever it reaches 3:1 (WCAG large text). Picking whichever
 * of black / white has the higher ratio put black letters on saturated blues
 * and reds, which looks like a mistake. Light colours keep ink.
 */
export const AVATAR_INK = '#111110';
export const AVATAR_WHITE = '#FFFFFF';
const MIN_WHITE_CONTRAST = 3;

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of `#RGB` / `#RRGGBB`; null when it is not a hex colour. */
export function hexLuminance(hex: string | null | undefined): number | null {
  const raw = (hex ?? '').trim().replace(/^#/, '');
  const full = raw.length === 3 ? [...raw].map((c) => c + c).join('') : raw;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const n = parseInt(full, 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function avatarInk(fill: string | null | undefined): typeof AVATAR_INK | typeof AVATAR_WHITE {
  const lum = hexLuminance(fill);
  // No usable colour: callers fall back to the ink fill, so white reads.
  if (lum === null) return AVATAR_WHITE;
  return 1.05 / (lum + 0.05) >= MIN_WHITE_CONTRAST ? AVATAR_WHITE : AVATAR_INK;
}
