import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { applySegmentOverride, computeDaysSinceLastVisit, computeSegment, isCustomerSegment, type CustomerSegment } from '@/lib/customers';
import { lastDaysWindow } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

/**
 * The owner's customer list, read once for both the page and its CSV file:
 * one row per person who left an e-mail or a phone number with a rating and
 * gave consent, per business.
 *
 * The group, the number of ratings and the average come from everything the
 * person ever left. The period only decides who is listed (last rating
 * inside it): counted inside the period, "Kayıp" (not back for 90 days)
 * could never have anyone in it and a regular looked like a new customer.
 */
export const CUSTOMER_PERIODS = { '7d': 7, '30d': 30, '90d': 90 } as const;
export type CustomerPeriod = keyof typeof CUSTOMER_PERIODS | 'all';

export function parseCustomerPeriod(raw: string | null | undefined): CustomerPeriod {
  return raw && raw in CUSTOMER_PERIODS ? (raw as CustomerPeriod) : 'all';
}

/** Newest customers read at most; a longer list says so on the page. */
export const CUSTOMER_LIST_LIMIT = 5000;

export interface CustomerListRow {
  /** "<business id>|<contact>": the id of the detail panel and bulk actions. */
  key: string;
  restaurantId: string;
  restaurantName: string | null;
  contactKey: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  segment: CustomerSegment;
  ratings: number;
  avgRating: number;
  lastRating: number;
  /** The newest thing they wrote; null when they only gave stars. */
  lastComment: string | null;
  /** QR label of the newest rating. */
  lastPoint: string | null;
  firstAt: Date;
  lastAt: Date;
  archived: boolean;
}

interface CustomerSqlRow {
  restaurant_id: string;
  restaurant_name: string | null;
  contact_key: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  rating_count: bigint;
  avg_rating: number;
  last_rating: number;
  last_comment: string | null;
  last_point: string | null;
  first_at: Date;
  last_at: Date;
}

/** `%`, `_` and `\` typed into the search box are plain characters. */
function likePattern(search: string): string {
  return `%${search.toLowerCase().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function loadCustomerList({
  restaurantIds,
  period,
  search,
  now = new Date(),
}: {
  /** Businesses the viewer may see (already checked by the caller). */
  restaurantIds: string[];
  period: CustomerPeriod;
  search?: string | null;
  now?: Date;
}): Promise<{ rows: CustomerListRow[]; truncated: boolean }> {
  if (restaurantIds.length === 0) return { rows: [], truncated: false };

  const having: Prisma.Sql[] = [];
  if (period !== 'all') {
    const { start } = lastDaysWindow(CUSTOMER_PERIODS[period], now, resolveDisplayTimeZone());
    having.push(Prisma.sql`MAX(f.created_at) >= (${start}::timestamptz AT TIME ZONE 'UTC')`);
  }
  if (search) {
    const like = likePattern(search);
    having.push(Prisma.sql`BOOL_OR(
      LOWER(COALESCE(f.name, '')) LIKE ${like}
      OR LOWER(COALESCE(f.email, '')) LIKE ${like}
      OR LOWER(COALESCE(f.phone, '')) LIKE ${like}
      OR LOWER(COALESCE(f.comment, '')) LIKE ${like}
    )`);
  }
  const havingSql = having.length > 0 ? Prisma.sql`HAVING ${Prisma.join(having, ' AND ')}` : Prisma.empty;

  const [found, archives, overrides] = await Promise.all([
    prisma.$queryRaw<CustomerSqlRow[]>(Prisma.sql`
      SELECT
        f.restaurant_id,
        r.name AS restaurant_name,
        COALESCE(NULLIF(LOWER(TRIM(f.email)), ''), NULLIF(TRIM(f.phone), '')) AS contact_key,
        (ARRAY_AGG(f.name ORDER BY f.created_at DESC) FILTER (WHERE NULLIF(TRIM(f.name), '') IS NOT NULL))[1] AS name,
        (ARRAY_AGG(f.email ORDER BY f.created_at DESC) FILTER (WHERE NULLIF(TRIM(f.email), '') IS NOT NULL))[1] AS email,
        (ARRAY_AGG(f.phone ORDER BY f.created_at DESC) FILTER (WHERE NULLIF(TRIM(f.phone), '') IS NOT NULL))[1] AS phone,
        COUNT(*)::bigint AS rating_count,
        AVG(f.rating)::float AS avg_rating,
        (ARRAY_AGG(f.rating ORDER BY f.created_at DESC))[1] AS last_rating,
        (ARRAY_AGG(f.comment ORDER BY f.created_at DESC) FILTER (WHERE NULLIF(TRIM(f.comment), '') IS NOT NULL))[1] AS last_comment,
        (ARRAY_AGG(f.table_number ORDER BY f.created_at DESC))[1] AS last_point,
        MIN(f.created_at) AS first_at,
        MAX(f.created_at) AS last_at
      FROM feedback f
      LEFT JOIN restaurants r ON r.id = f.restaurant_id
      WHERE f.has_kvkk_consent = TRUE
        AND f.restaurant_id IN (${Prisma.join(restaurantIds)})
        AND COALESCE(NULLIF(LOWER(TRIM(f.email)), ''), NULLIF(TRIM(f.phone), '')) IS NOT NULL
      GROUP BY f.restaurant_id, r.name, contact_key
      ${havingSql}
      ORDER BY MAX(f.created_at) DESC
      LIMIT ${CUSTOMER_LIST_LIMIT}
    `),
    prisma.customerArchive.findMany({
      where: { restaurantId: { in: restaurantIds } },
      select: { restaurantId: true, contactKey: true },
    }),
    prisma.customerSegmentOverride.findMany({
      where: { restaurantId: { in: restaurantIds } },
      select: { restaurantId: true, contactKey: true, manualSegment: true },
    }),
  ]);

  const archivedKeys = new Set(archives.map((a) => `${a.restaurantId}|${a.contactKey}`));
  const groupByKey = new Map<string, CustomerSegment>();
  for (const o of overrides) {
    if (isCustomerSegment(o.manualSegment)) groupByKey.set(`${o.restaurantId}|${o.contactKey}`, o.manualSegment);
  }

  const rows = found.map((r): CustomerListRow => {
    const key = `${r.restaurant_id}|${r.contact_key}`;
    const ratings = Number(r.rating_count);
    const computed = computeSegment({
      visits: ratings,
      avgRating: r.avg_rating,
      daysSinceLastVisit: computeDaysSinceLastVisit(r.last_at, now),
    });
    return {
      key,
      restaurantId: r.restaurant_id,
      restaurantName: r.restaurant_name,
      contactKey: r.contact_key,
      name: r.name,
      email: r.email,
      phone: r.phone,
      // The group the owner picked by hand wins over the computed one.
      segment: applySegmentOverride(computed, key, groupByKey),
      ratings,
      avgRating: r.avg_rating,
      lastRating: r.last_rating,
      lastComment: r.last_comment,
      lastPoint: r.last_point,
      firstAt: r.first_at,
      lastAt: r.last_at,
      archived: archivedKeys.has(key),
    };
  });

  return { rows, truncated: found.length >= CUSTOMER_LIST_LIMIT };
}
