// Public menu designs — the catalogue and the pure resolver.
//
// Each design is a complete look with its own renderer
// (src/components/menu/designs/<id>/) and its own owner options
// (src/lib/menu-designs/<id>.ts). What owners store — restaurants.menu_design
// JSON + menu_accent_color (+ logo / cover) — is turned here into ONE object:
// the design, its effective options and a closed set of CSS custom
// properties (`style`), the only design data the public menu writes into the
// DOM. Owner input is enumerated option ids, a normalised `#RRGGBB` and a
// sanitised plain-text tagline, so it can never inject CSS.
//
// Client-safe and pure: no zod (menu-design-schema.ts, server only), no
// React, no next/font, no Prisma, no Date / randomness / locale calls.
//
// History: until 2026-12 the menu had 12 token presets (`menu_theme` family +
// `menu_design` v1). They were removed on the owner's request; v1 rows are
// read as the default design (a v1 tagline is kept), `menu_theme` is no
// longer read.

import { normaliseHex } from '@/lib/qr-colors';
import { MAVI, MAVI_SANS, MAVI_SERIF } from './menu-designs/mavi';
import type { MenuDesignDef, MenuStyleVar } from './menu-designs/types';

export type { MenuDesignDef, MenuOptionDef, MenuText } from './menu-designs/types';

export const MENU_DESIGN_VERSION = 2 as const;
export const MENU_TAGLINE_MAX = 80;

/** Every design id (stored in `menu_design.design`). Add new designs here. */
export const MENU_DESIGN_IDS = ['mavi'] as const;
export type MenuDesignId = (typeof MENU_DESIGN_IDS)[number];

/** What renders when nothing (or something unreadable) is stored. */
export const DEFAULT_MENU_DESIGN: MenuDesignId = 'mavi';

export const MENU_DESIGNS: Record<MenuDesignId, MenuDesignDef> = {
  mavi: MAVI,
};

/** Gallery order in the Studio. */
export const MENU_DESIGN_ORDER: readonly MenuDesignId[] = ['mavi'];

/** Every font stack literal a design may write into `style` (tests whitelist these). */
export const MENU_FONT_STACKS: readonly string[] = [MAVI_SANS, MAVI_SERIF];

/** What `restaurants.menu_design` holds (v2). Absent option = the design's default. */
export interface MenuDesign {
  v: 2;
  design: MenuDesignId;
  options?: Record<string, string>;
  tagline?: string;
}

const hasOwn = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

export function isMenuDesignId(value: unknown): value is MenuDesignId {
  return typeof value === 'string' && (MENU_DESIGN_IDS as readonly string[]).includes(value);
}

/** True when `value` is one of the values design `id` offers for option `key`. */
export function isOptionValue(id: MenuDesignId, key: string, value: unknown): value is string {
  const opt = MENU_DESIGNS[id].options.find((o) => o.key === key);
  return Boolean(opt && typeof value === 'string' && opt.values.some((v) => v.id === value));
}

/** Every option of design `id` at its default. */
export function defaultOptions(id: MenuDesignId): Record<string, string> {
  return Object.fromEntries(MENU_DESIGNS[id].options.map((o) => [o.key, o.default]));
}

/**
 * Owner tagline → safe plain text, or null. NFC, control / format characters
 * and line/paragraph separators become spaces, whitespace collapses, trimmed;
 * empty or longer than MENU_TAGLINE_MAX → null. Rendered as a React text node
 * only (never dangerouslySetInnerHTML).
 */
export function sanitizeTagline(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw
    .normalize('NFC')
    // Every control / format character except the joiners: U+200D builds
    // emoji such as 🧑‍🍳 and U+200C is needed in Persian. Bidi controls and the
    // rest of Cf still become spaces.
    .replace(/(?![\u200C\u200D])[\p{Cc}\p{Cf}\u2028\u2029]/gu, ' ')
    // A joiner only joins between two visible characters; a stray one at an
    // edge or next to a space is dropped (it would render as nothing).
    .replace(/(^|\s)[\u200C\u200D]+|[\u200C\u200D]+(?=\s|$)/gu, '$1')
    .replace(/\s+/gu, ' ')
    .trim();
  if (!s || s.length > MENU_TAGLINE_MAX) return null;
  return s;
}

/**
 * Tolerant reader for `restaurants.menu_design`. Never throws. v2 → the
 * design with its valid options (unknown keys / values dropped); a v1 row
 * (the retired presets) → the default design, keeping its tagline; anything
 * else → null.
 */
export function readMenuDesign(raw: unknown): MenuDesign | null {
  try {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    const tagline = hasOwn(o, 'tagline') ? sanitizeTagline(o.tagline) : null;
    if (o.v === 1) return tagline ? { v: 2, design: DEFAULT_MENU_DESIGN, tagline } : null;
    if (o.v !== MENU_DESIGN_VERSION || !isMenuDesignId(o.design)) return null;
    const d: MenuDesign = { v: 2, design: o.design };
    const rawOptions = o.options;
    if (rawOptions && typeof rawOptions === 'object' && !Array.isArray(rawOptions)) {
      const options: Record<string, string> = {};
      for (const opt of MENU_DESIGNS[o.design].options) {
        const value = (rawOptions as Record<string, unknown>)[opt.key];
        if (hasOwn(rawOptions, opt.key) && isOptionValue(o.design, opt.key, value)) options[opt.key] = value;
      }
      if (Object.keys(options).length > 0) d.options = options;
    }
    if (tagline) d.tagline = tagline;
    return d;
  } catch {
    return null;
  }
}

/**
 * The stored form (client and server use the same function): options equal
 * to the design's default and unknown ones are dropped, options come in the
 * design's order, the tagline is kept only when non-empty after sanitising,
 * and the default design with nothing else is `null` (SQL NULL).
 */
export function normalizeMenuDesign(d: MenuDesign | null): MenuDesign | null {
  if (!d || !isMenuDesignId(d.design)) return null;
  const out: MenuDesign = { v: 2, design: d.design };
  const options: Record<string, string> = {};
  for (const opt of MENU_DESIGNS[d.design].options) {
    const value = d.options?.[opt.key];
    if (value === undefined || value === opt.default || !isOptionValue(d.design, opt.key, value)) continue;
    options[opt.key] = value;
  }
  if (Object.keys(options).length > 0) out.options = options;
  const tagline = sanitizeTagline(d.tagline);
  if (tagline) out.tagline = tagline;
  if (out.design === DEFAULT_MENU_DESIGN && !out.options && !out.tagline) return null;
  return out;
}

/** Order-independent identity of a design (`'null'` for none). */
export function designKey(d: MenuDesign | null): string {
  const n = normalizeMenuDesign(d);
  return n ? JSON.stringify(n) : 'null';
}

/** Number of options changed from the design's defaults (the admin summary line). */
export function countOverrides(d: MenuDesign | null): number {
  return Object.keys(normalizeMenuDesign(d)?.options ?? {}).length;
}

/** The design a stored value renders. */
export function designIdOf(d: MenuDesign | null): MenuDesignId {
  return d && isMenuDesignId(d.design) ? d.design : DEFAULT_MENU_DESIGN;
}

// ─── Resolver ───────────────────────────────────────────────────────────────

export type MenuScopeStyle = Partial<Record<MenuStyleVar, string>> & { colorScheme: 'light' | 'dark' };

/**
 * Every `style` value matches this, or is one of `MENU_FONT_STACKS`. No value
 * can contain `;`, braces, angle brackets, `url(` or `expression`.
 */
export const STYLE_VALUE_RE =
  /^(#[0-9A-F]{6}|-?\d+(\.\d+)?(px|em)?|normal|italic|lowercase|none|light|dark|var\(--[a-z0-9-]+\))$/;

export interface ResolvedMenuDesign {
  designId: MenuDesignId;
  def: MenuDesignDef;
  /** Every option of the design: stored choices over defaults, adjusted to what the menu has (no logo → name). */
  options: Record<string, string>;
  tagline: string | null;
  /** The owner's colour (normalised) or the design's own. */
  accent: string;
  /** The colour text actually uses (may be darker than `accent`). */
  accentText: string;
  /** The owner's colour was changed somewhere to stay readable. */
  accentAdjusted: boolean;
  scheme: 'light' | 'dark';
  themeColor: string;
  /** The ONLY design object written into the DOM (scope `style`). */
  style: MenuScopeStyle;
}

/**
 * Resolve everything the public menu needs from the stored row. Pure and
 * deterministic: the same input always yields a deep-equal result.
 */
export function resolveMenuDesign(input: {
  menuAccentColor: string | null | undefined;
  menuDesign: unknown;
  hasLogo?: boolean;
  hasCover?: boolean;
}): ResolvedMenuDesign {
  const design = readMenuDesign(input.menuDesign);
  const designId = designIdOf(design);
  const def = MENU_DESIGNS[designId];
  const options = { ...defaultOptions(designId), ...(design?.options ?? {}) };
  for (const opt of def.options) {
    if (opt.needs === 'logo' && !input.hasLogo) options[opt.key] = opt.default;
    if (opt.needs === 'cover' && !input.hasCover) options[opt.key] = opt.default;
  }
  const accent =
    normaliseHex(typeof input.menuAccentColor === 'string' ? input.menuAccentColor : '') ?? def.defaultAccent;
  const tokens = def.tokens({ accent, options });
  return {
    designId,
    def,
    options,
    tagline: design?.tagline ?? null,
    accent,
    accentText: tokens.accentText,
    accentAdjusted: tokens.accentAdjusted,
    scheme: tokens.scheme,
    themeColor: tokens.themeColor,
    style: { ...tokens.vars, colorScheme: tokens.scheme },
  };
}
