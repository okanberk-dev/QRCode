/**
 * Pure helpers shared by the owner and admin search palettes: accent- and
 * case-insensitive matching (Turkish aware) with the matched range mapped
 * back to the original text, comment snippets, short dates and the
 * "recently opened" list kept in localStorage.
 *
 * No React here, so the helpers can be unit tested on their own.
 */

import { foldForSearch, foldQuery } from '@/lib/search-fold';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export type SearchLocale = 'tr' | 'en';

// ── Matching ───────────────────────────────────────────────────────────────

/** Folded text plus, for every folded char, the index of its source char. */
function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const f = foldForSearch(text[i]);
    for (let k = 0; k < f.length; k += 1) {
      folded += f[k];
      map.push(i);
    }
  }
  return { folded, map };
}

/** `[start, end)` of the first match in the original text, or null. */
export function findMatch(text: string, query: string): [number, number] | null {
  const q = foldQuery(query);
  if (!q || !text) return null;
  const { folded, map } = foldWithMap(text);
  const at = folded.indexOf(q);
  if (at < 0) return null;
  return [map[at], map[at + q.length - 1] + 1];
}

/**
 * True when every word of the query is in one of the fields, whatever their
 * order ("personel giriş" finds a page with the keywords "giriş" and
 * "personel"). An empty query matches.
 */
export function matchesQuery(fields: ReadonlyArray<string | null | undefined>, query: string): boolean {
  const folded = fields.flatMap((field) => (field ? [foldForSearch(field)] : []));
  return foldQuery(query)
    .split(' ')
    .every((word) => !word || folded.some((field) => field.includes(word)));
}

/** 0 = the name starts with it, 1 = a word of the name does, 2 = the name contains it, 3 = keywords only. */
function nameRank(names: readonly string[], words: readonly string[]): number {
  const ranks = names.map((name) => {
    const folded = foldForSearch(name);
    if (!words.every((word) => folded.includes(word))) return 3;
    if (folded.startsWith(words.join(' '))) return 0;
    const parts = folded.split(/\s+/);
    return words.every((word) => parts.some((part) => part.startsWith(word))) ? 1 : 2;
  });
  return Math.min(3, ...ranks);
}

/**
 * Rows whose own name matches come before rows found by a keyword ("sadakat"
 * is the loyalty card first, the modules page after it). Rows of the same
 * kind keep their order.
 */
export function nameMatchesFirst<T>(rows: readonly T[], namesOf: (row: T) => readonly string[], query: string): T[] {
  const words = foldQuery(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...rows];
  const rank = new Map(rows.map((row) => [row, nameRank(namesOf(row), words)]));
  return [...rows].sort((a, b) => rank.get(a)! - rank.get(b)!);
}

/**
 * One-line excerpt of a comment that keeps the matched words visible: the
 * start of the text when the match is near it, otherwise a window that opens
 * a little before the match (snapped to a word boundary) with a leading "…".
 */
export function snippetAround(text: string, query: string, max = 120): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const match = findMatch(clean, query);
  if (!match || match[0] < max * 0.45) return `${clean.slice(0, max - 1).trimEnd()}…`;
  let start = Math.max(0, match[0] - 32);
  const space = clean.lastIndexOf(' ', start + 12);
  if (space > start - 12 && space < match[0]) start = space + 1;
  const body = clean.slice(start, start + max - 2).trimEnd();
  const tail = start + max - 2 < clean.length ? '…' : '';
  return `…${body}${tail}`;
}

// ── Display ────────────────────────────────────────────────────────────────

/** Short relative date for result rows: "az önce", "3 sa önce", "12 Kas". */
export function formatPaletteDate(value: string | number, locale: SearchLocale, nowMs: number): string {
  const ts = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ts)) return '';
  const isTr = locale === 'tr';
  const mins = Math.floor((nowMs - ts) / 60000);
  if (mins < 1) return isTr ? 'az önce' : 'just now';
  if (mins < 60) return isTr ? `${mins} dk önce` : `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return isTr ? `${hours} sa önce` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return isTr ? `${days} gün önce` : `${days}d ago`;
  const timeZone = resolveDisplayTimeZone();
  const sameYear =
    new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(ts) ===
    new Intl.DateTimeFormat('en', { year: 'numeric', timeZone }).format(nowMs);
  return new Intl.DateTimeFormat(isTr ? 'tr-TR' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
    timeZone,
  }).format(ts);
}

const HEX = /^#[0-9a-f]{6}$/i;
/** The old Buaze default brand colour; a business that kept it chose nothing. */
const LEGACY_DEFAULT_BRAND = '#C6F24E';

/** A business colour worth showing on its avatar, or null for the neutral avatar. */
export function businessAvatarColor(color: string | null | undefined): string | null {
  if (!color || !HEX.test(color)) return null;
  if (color.toUpperCase() === LEGACY_DEFAULT_BRAND) return null;
  return color;
}

// ── Recently opened ────────────────────────────────────────────────────────

export const OWNER_RECENT_KEY = 'buaze:palette:recent:owner';
export const ADMIN_RECENT_KEY = 'buaze:palette:recent:admin';
export const RECENT_LIMIT = 5;

/**
 * One palette pick. Only panel pages and businesses are kept: never review
 * text, customer names or contact details.
 */
export interface RecentEntry {
  href: string;
  label: string;
  kind: 'page' | 'business';
  /** Business category; empty for pages. */
  sub?: string;
  at: number;
}

/** True for an in-panel path under `prefix` (e.g. `/tr/dashboard`, `/admin`). */
export function isPanelHref(href: string, prefix: string): boolean {
  if (!href.startsWith('/') || href.startsWith('//') || href.includes('\\') || href.includes('://')) return false;
  if (/\/\.\.?(\/|\?|$)/.test(href)) return false;
  return href === prefix || href.startsWith(`${prefix}/`) || href.startsWith(`${prefix}?`);
}

function sanitize(raw: unknown, prefix: string): RecentEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.href !== 'string' || r.href.length > 300 || !isPanelHref(r.href, prefix)) return null;
  if (typeof r.label !== 'string' || !r.label.trim() || r.label.length > 80) return null;
  if (r.kind !== 'page' && r.kind !== 'business') return null;
  const sub = typeof r.sub === 'string' && r.sub.length <= 80 ? r.sub : undefined;
  const at = typeof r.at === 'number' && Number.isFinite(r.at) ? r.at : 0;
  return { href: r.href, label: r.label.trim(), kind: r.kind, sub, at };
}

export function readRecent(key: string, prefix: string): RecentEntry[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: RecentEntry[] = [];
    for (const item of parsed) {
      const entry = sanitize(item, prefix);
      if (entry && !out.some((e) => e.href === entry.href)) out.push(entry);
      if (out.length >= RECENT_LIMIT) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Puts the entry first (deduplicated by href) and returns the new list. */
export function rememberRecent(key: string, prefix: string, entry: Omit<RecentEntry, 'at'>): RecentEntry[] {
  const clean = sanitize({ ...entry, at: Date.now() }, prefix);
  const current = readRecent(key, prefix);
  if (!clean) return current;
  const next = [clean, ...current.filter((e) => e.href !== clean.href)].slice(0, RECENT_LIMIT);
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    /* storage blocked (private mode): the list just is not kept */
  }
  return next;
}

export function clearRecent(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
