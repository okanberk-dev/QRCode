/**
 * "Fotoğraftan menü" — pure helpers (no network, no Prisma, client-safe).
 *
 * The owner uploads photos (or one PDF) of the menu they already have; the
 * server asks Claude to read it (`menu-photo-import-server.ts`) and this
 * module turns the model's answer into the text the Menu Studio already
 * understands:
 *
 *   Çorbalar:
 *   Mercimek Çorbası 90
 *   Ezogelin 95
 *
 * That text goes into the setup wizard's "Listemi yapıştır" step (empty menu)
 * or the "Liste yapıştır" sheet (existing menu). The owner reviews and edits
 * it there; nothing is created until they confirm. Category headers end with a
 * colon and every item line ends with its price, so `parsePasteBlock` /
 * `parseMenuLines` read it back exactly (`tests/menu-photo-import.test.ts`).
 */

import { MENU_BULK_MAX_ITEMS, MENU_BULK_NAME_MAX } from './menu-bulk-parse';

/** Longest category name (mirrors the setup wizard / category validation). */
export const IMPORT_CATEGORY_NAME_MAX = 80;
/** Most categories one import fills (mirrors `SETUP_MAX_CATEGORIES`). */
export const IMPORT_MAX_CATEGORIES = 20;
/** Items per category: one bulk request / one paste section. Longer categories are split. */
export const IMPORT_MAX_ITEMS_PER_CATEGORY = MENU_BULK_MAX_ITEMS;
/** Names of unpriced items we report back (the rest are only counted). */
export const IMPORT_UNPRICED_LIST_MAX = 12;

/** Upload limits shared by the dialog and the route. */
export const IMPORT_MAX_IMAGES = 4;
export const IMPORT_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const IMPORT_MAX_PDF_BYTES = 10 * 1024 * 1024;
export const IMPORT_MAX_PDF_PAGES = 8;
export const IMPORT_MAX_TOTAL_BYTES = 20 * 1024 * 1024;
/** Longest image edge sent to the model (high-resolution vision limit). */
export const IMPORT_IMAGE_MAX_EDGE = 2576;
export const IMPORT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;

/** JSON schema of the model's answer (structured outputs: no length / number constraints). */
export const MENU_IMPORT_SCHEMA = {
  type: 'object',
  properties: {
    isMenu: { type: 'boolean' },
    currency: { type: 'string' },
    categories: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                price: { anyOf: [{ type: 'number' }, { type: 'null' }] },
              },
              required: ['name', 'price'],
              additionalProperties: false,
            },
          },
        },
        required: ['name', 'items'],
        additionalProperties: false,
      },
    },
  },
  required: ['isMenu', 'currency', 'categories'],
  additionalProperties: false,
} as const;

export interface ImportedItem {
  name: string;
  priceCents: number;
}

export interface ImportedCategory {
  name: string;
  items: ImportedItem[];
}

export interface ImportedMenu {
  categories: ImportedCategory[];
  /** Items whose price could not be read (first `IMPORT_UNPRICED_LIST_MAX` names). */
  unpriced: string[];
  unpricedCount: number;
  /** Categories or items were left out because the menu is larger than one import. */
  truncated: boolean;
  /** Currency the model saw when it is not Turkish lira (prices are kept as numbers). */
  foreignCurrency: string | null;
  itemCount: number;
}

// Control, format and zero-width characters never belong in a menu name.
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const LEADING_MARKS = /^[\s\-•*·–—#>.]+/;
const TRAILING_MARKS = /[\s:;|–—\-.,]+$/;

/** One clean line of text, or '' (names never contain a line break). */
export function cleanImportName(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  let text = value.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim();
  text = text.replace(LEADING_MARKS, '').replace(TRAILING_MARKS, '').trim();
  if (text.length > max) text = text.slice(0, max).replace(TRAILING_MARKS, '').trim();
  return text;
}

/** A price in major units (185, 12.5) as cents; null when missing or unusable. */
export function importPriceToCents(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value <= 0 || value > 10_000_000) return null;
  return Math.round(value * 100);
}

/** An item name has to say something: not only digits, signs or a currency. */
function isMeaningfulName(name: string): boolean {
  return /\p{L}/u.test(name);
}

function categoryKey(name: string): string {
  return name.toLocaleLowerCase('tr-TR');
}

/**
 * The model's raw answer → a menu the wizard can take. Never throws: anything
 * that does not match the schema is dropped. Categories with the same name are
 * merged, identical lines inside a category are kept once, categories longer
 * than one paste section are split ("Ana yemekler (2)"), and the whole result
 * is capped at `IMPORT_MAX_CATEGORIES`.
 */
export function normalizeImportedMenu(raw: unknown, isTr: boolean): ImportedMenu {
  const result: ImportedMenu = {
    categories: [],
    unpriced: [],
    unpricedCount: 0,
    truncated: false,
    foreignCurrency: null,
    itemCount: 0,
  };
  if (!raw || typeof raw !== 'object') return result;
  const data = raw as { currency?: unknown; categories?: unknown };

  const currency = typeof data.currency === 'string' ? data.currency.trim().toUpperCase().slice(0, 8) : '';
  if (currency && !['TRY', 'TL', '₺'].includes(currency)) result.foreignCurrency = currency;

  const merged = new Map<string, ImportedCategory>();
  const order: ImportedCategory[] = [];
  const fallbackName = isTr ? 'Menü' : 'Menu';

  for (const rawCategory of Array.isArray(data.categories) ? data.categories : []) {
    if (!rawCategory || typeof rawCategory !== 'object') continue;
    const c = rawCategory as { name?: unknown; items?: unknown };
    const name = cleanImportName(c.name, IMPORT_CATEGORY_NAME_MAX) || fallbackName;
    let category = merged.get(categoryKey(name));
    if (!category) {
      category = { name, items: [] };
      merged.set(categoryKey(name), category);
      order.push(category);
    }
    const seen = new Set(category.items.map((i) => `${categoryKey(i.name)}|${i.priceCents}`));
    for (const rawItem of Array.isArray(c.items) ? c.items : []) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const it = rawItem as { name?: unknown; price?: unknown };
      const itemName = cleanImportName(it.name, MENU_BULK_NAME_MAX);
      if (!itemName || !isMeaningfulName(itemName)) continue;
      const priceCents = importPriceToCents(it.price);
      if (priceCents === null) {
        result.unpricedCount += 1;
        if (result.unpriced.length < IMPORT_UNPRICED_LIST_MAX) result.unpriced.push(itemName);
        continue;
      }
      const key = `${categoryKey(itemName)}|${priceCents}`;
      if (seen.has(key)) continue;
      seen.add(key);
      category.items.push({ name: itemName, priceCents });
    }
  }

  for (const category of order) {
    if (category.items.length === 0) continue;
    for (let start = 0, part = 1; start < category.items.length; start += IMPORT_MAX_ITEMS_PER_CATEGORY, part += 1) {
      if (result.categories.length >= IMPORT_MAX_CATEGORIES) {
        result.truncated = true;
        break;
      }
      const suffix = part === 1 ? '' : ` (${part})`;
      const base = category.name.slice(0, IMPORT_CATEGORY_NAME_MAX - suffix.length).trim();
      result.categories.push({
        name: `${base}${suffix}`,
        items: category.items.slice(start, start + IMPORT_MAX_ITEMS_PER_CATEGORY),
      });
    }
    if (result.truncated) break;
  }
  result.itemCount = result.categories.reduce((n, c) => n + c.items.length, 0);
  return result;
}

/** A price as the owner would type it: `185`, `185,50` (Turkish) / `185.50`. */
export function importPriceText(cents: number, isTr: boolean): string {
  if (cents % 100 === 0) return String(cents / 100);
  const text = (cents / 100).toFixed(2);
  return isTr ? text.replace('.', ',') : text;
}

/** The menu as paste text: a "Header:" line per category, then "Name price" lines. */
export function importedMenuToText(menu: Pick<ImportedMenu, 'categories'>, isTr: boolean): string {
  return menu.categories
    .map((c) => [`${c.name}:`, ...c.items.map((i) => `${i.name} ${importPriceText(i.priceCents, isTr)}`)].join('\n'))
    .join('\n\n');
}

/**
 * Pages of a PDF, counted from its page objects. Returns 0 when the pages sit
 * in compressed object streams (the byte cap still applies then).
 */
export function countPdfPages(bytes: Uint8Array): number {
  const text = new TextDecoder('latin1').decode(bytes);
  const matches = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  return matches ? matches.length : 0;
}

export function isPdfBytes(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
}

/** Error codes the route answers with (mapped to owner text by `mapMenuApiError`). */
export type MenuImportErrorCode =
  | 'IMPORT_NO_FILES'
  | 'IMPORT_TOO_MANY_FILES'
  | 'IMPORT_FILE_TYPE'
  | 'IMPORT_FILE_TOO_LARGE'
  | 'IMPORT_PDF_TOO_LONG'
  | 'IMPORT_UNREADABLE'
  | 'IMPORT_TOO_LONG'
  | 'IMPORT_NOT_A_MENU'
  | 'IMPORT_EMPTY'
  | 'IMPORT_UNAVAILABLE'
  | 'IMPORT_DAILY_LIMIT'
  | 'IMPORT_RATE_LIMITED';
