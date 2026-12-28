import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { foldQuery } from '@/lib/search-fold';

/**
 * Database side of the letter-folding search (src/lib/search-fold.ts). ILIKE
 * keeps "ı" and "i", "ü" and "u" apart, so "guzel" found nothing. The columns
 * are folded in the query itself: no extension and no extra column. Callers
 * pass the ids on as `{ id: { in: ids } }` next to their other filters.
 * tests/text-search-db.test.ts (needs a local database) checks that this and
 * the browser fold agree.
 */

/** Newest matches kept; more than anyone pages through. */
export const TEXT_SEARCH_LIMIT = 5_000;

/** ı/I become i, accents go (also the dot of İ), then lower case. */
export function foldedSql(column: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`lower(regexp_replace(normalize(translate(coalesce(${column}, ''), 'Iı', 'ii'), NFD), '[\\u0300-\\u036f]', '', 'g'))`;
}

function anyFieldHas(columns: Prisma.Sql[], q: string): Prisma.Sql {
  // strpos, not LIKE: "%" and "_" in the typed text are plain characters.
  return Prisma.join(columns.map((c) => Prisma.sql`strpos(${foldedSql(c)}, ${q}) > 0`), ' OR ');
}

/**
 * Feedback whose comment, customer name or e-mail holds the text. Only the
 * given businesses are read; `null` = every business (superadmin).
 */
export async function searchFeedbackIds(restaurantIds: readonly string[] | null, query: string): Promise<string[]> {
  const q = foldQuery(query);
  if (!q || (restaurantIds && restaurantIds.length === 0)) return [];
  const scope = restaurantIds ? Prisma.sql`"restaurant_id" IN (${Prisma.join([...restaurantIds])}) AND` : Prisma.empty;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "feedback"
    WHERE ${scope} (${anyFieldHas([Prisma.sql`"comment"`, Prisma.sql`"name"`, Prisma.sql`"email"`], q)})
    ORDER BY "created_at" DESC
    LIMIT ${TEXT_SEARCH_LIMIT}`;
  return rows.map((r) => r.id);
}

/** The businesses a Prisma `restaurantId` filter covers, for `searchFeedbackIds`. */
export function restaurantIdsOf(filter: Prisma.FeedbackWhereInput['restaurantId']): string[] | null {
  if (filter === undefined) return null;
  if (typeof filter === 'string') return [filter];
  if (filter && typeof filter === 'object' && Array.isArray(filter.in)) return [...filter.in];
  // Any other shape is not a scope this search understands: match nothing.
  return [];
}

/** Stored Google reviews of one business whose reviewer, text, translation or reply holds the text. */
export async function searchGoogleReviewIds(restaurantId: string, query: string): Promise<string[]> {
  const q = foldQuery(query);
  if (!q) return [];
  const columns = [
    Prisma.sql`"reviewer_name"`,
    Prisma.sql`"original_text"`,
    Prisma.sql`"translated_text"`,
    Prisma.sql`"reply_comment"`,
  ];
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "google_reviews"
    WHERE "restaurant_id" = ${restaurantId} AND (${anyFieldHas(columns, q)})
    ORDER BY "create_time" DESC NULLS LAST
    LIMIT ${TEXT_SEARCH_LIMIT}`;
  return rows.map((r) => r.id);
}
