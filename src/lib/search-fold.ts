/**
 * Letter folding for search: "guzel" finds "güzel", "BEKLEDIM" finds
 * "BEKLEDİM" (ı/i/I/İ, ş/s, ğ/g, ç/c, ö/o, ü/u, upper/lower case, accents).
 * The browser lists, the search palettes and the database queries
 * (src/lib/text-search.ts) all compare folded text, so the same words find
 * the same reviews everywhere. Pure and client-safe (tests/search-fold.test.ts).
 */

/**
 * Turkish lower case, accents removed, dotless ı treated as i. The SQL in
 * src/lib/text-search.ts does the same steps.
 */
export function foldForSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');
}

/** What the person typed, folded, with single spaces. */
export function foldQuery(query: string): string {
  return foldForSearch(query.trim().replace(/\s+/g, ' '));
}

/** True when one of the fields holds the typed text; an empty query matches everything. */
export function foldedIncludes(fields: ReadonlyArray<string | null | undefined>, query: string): boolean {
  const q = foldQuery(query);
  return !q || fields.some((field) => !!field && foldForSearch(field).includes(q));
}
