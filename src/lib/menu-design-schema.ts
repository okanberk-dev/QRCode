// Write-side validation for the menu design (v2: design + options + tagline).
//
// Zod lives here, NOT in menu-design.ts: this module is imported only by API
// routes and tests, never by client code, so zod stays out of the public menu
// and Studio bundles. Owners can only send enumerated option values, a `#RRGGBB`
// colour (normalised) and one sanitised plain-text tagline — never CSS or HTML.

import { z } from 'zod';
import { normaliseHex } from './qr-colors';
import { MENU_DESIGNS, MENU_DESIGN_IDS, isOptionValue, sanitizeTagline, type MenuDesignId } from './menu-design';

// Empty after sanitising (or over 80 characters) → reject; to clear the tagline
// the client sends no `tagline` key.
const tagline = z
  .string()
  .max(400)
  .transform((s) => sanitizeTagline(s))
  .refine((s): s is string => s !== null, 'invalid_tagline');

/**
 * `{ v: 2, design, options?, tagline? }`. Every option key must be one the
 * design offers and every value one of its values (unknown → 400): the
 * Studio only sends what the catalogue lists, so anything else is a bug or
 * tampering, not something to drop silently.
 */
export const MenuDesignWriteSchema = z
  .strictObject({
    v: z.literal(2),
    design: z.enum(MENU_DESIGN_IDS),
    options: z.record(z.string().max(40), z.string().max(40)).optional(),
    tagline: tagline.optional(),
  })
  .superRefine((d, ctx) => {
    const id = d.design as MenuDesignId;
    for (const [key, value] of Object.entries(d.options ?? {})) {
      if (!MENU_DESIGNS[id].options.some((o) => o.key === key)) {
        ctx.addIssue({ code: 'custom', path: ['options', key], message: 'unknown_option' });
      } else if (!isOptionValue(id, key, value)) {
        ctx.addIssue({ code: 'custom', path: ['options', key], message: 'invalid_option_value' });
      }
    }
  });

/** #RGB or #RRGGBB in, uppercase #RRGGBB out (Undo of legacy #RGB rows keeps working). */
export const AccentWrite = z
  .string()
  .transform((s) => normaliseHex(s))
  .refine((s): s is string => s !== null, 'invalid_hex_color');

/** The upload route caps the cover at 380 KB binary ≈ 519k base64 characters. */
export const MENU_COVER_MAX_CHARS = 520_000;
const RASTER_DATA_URL = /^data:image\/(jpeg|jpg|png|webp|avif);base64,/i;

/** Raster data URL only (no http, no SVG, no GIF); '' or null clears it. */
export const CoverWrite = z.union([
  z.null(),
  z.literal('').transform(() => null),
  z.string().max(MENU_COVER_MAX_CHARS).regex(RASTER_DATA_URL, 'IMAGE_FORMAT'),
]);
