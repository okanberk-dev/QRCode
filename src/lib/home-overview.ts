/**
 * Owner home: the three breakdowns under the rating overview (how the stars
 * split, which QR points bring ratings, which review pages were opened),
 * worked out from the rating rows the page already reads for the chart — no
 * extra query. Pure, tested in tests/home-overview.test.ts.
 */
import { openedReviewPage } from './feedback-metrics';
import { normalizeQrLabel } from './qr-performance';

/** Period of the owner home (`?scope=`). Rolling windows, except the year. */
export type DashboardScope = '7d' | '30d' | '90d' | 'ytd';

export const DASHBOARD_SCOPES: readonly DashboardScope[] = ['7d', '30d', '90d', 'ytd'];
/** Thirty days: a week is too thin to read an average from. */
export const DEFAULT_DASHBOARD_SCOPE: DashboardScope = '30d';

export function parseDashboardScope(value: unknown): DashboardScope {
  return typeof value === 'string' && (DASHBOARD_SCOPES as readonly string[]).includes(value)
    ? (value as DashboardScope)
    : DEFAULT_DASHBOARD_SCOPE;
}

/** Card title / button text of a period, and what its changes compare with. */
export const DASHBOARD_SCOPE_TEXT: Record<DashboardScope, { tr: string; en: string; vsTr: string; vsEn: string }> = {
  '7d': { tr: 'Son 7 gün', en: 'Last 7 days', vsTr: 'önceki 7 güne göre', vsEn: 'vs previous 7 days' },
  '30d': { tr: 'Son 30 gün', en: 'Last 30 days', vsTr: 'önceki 30 güne göre', vsEn: 'vs previous 30 days' },
  '90d': { tr: 'Son 90 gün', en: 'Last 90 days', vsTr: 'önceki 90 güne göre', vsEn: 'vs previous 90 days' },
  ytd: { tr: 'Bu yıl', en: 'This year', vsTr: 'geçen yılın aynı dönemine göre', vsEn: 'vs the same period last year' },
};

export interface HomeRatingRow {
  createdAt: Date;
  rating: number | null;
  redirected: boolean;
  platform: string | null;
  tableNumber: string | null;
}

/** How many ratings, their average, how many opened a review page and how many left a note. */
export function periodTotals(rows: HomeRatingRow[]): { ratings: number; average: number | null; redirects: number; feedback: number } {
  let sum = 0;
  let scored = 0;
  let redirects = 0;
  let feedback = 0;
  for (const r of rows) {
    if (r.rating && r.rating >= 1) {
      sum += r.rating;
      scored += 1;
    }
    if (openedReviewPage(r)) redirects += 1;
    if (!r.redirected) feedback += 1;
  }
  return { ratings: rows.length, average: scored > 0 ? sum / scored : null, redirects, feedback };
}

export interface StarBucket {
  stars: 1 | 2 | 3 | 4 | 5;
  count: number;
  /** Share of all ratings, whole percent. */
  share: number;
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** 5★ first. Empty ratings are ignored. */
export function starBreakdown(rows: HomeRatingRow[]): { total: number; buckets: StarBucket[] } {
  const counts = [0, 0, 0, 0, 0];
  for (const r of rows) {
    const star = Math.round(r.rating ?? 0);
    if (star >= 1 && star <= 5) counts[star - 1] += 1;
  }
  const total = counts.reduce((a, b) => a + b, 0);
  const buckets = ([5, 4, 3, 2, 1] as const).map((stars) => ({
    stars,
    count: counts[stars - 1],
    share: pct(counts[stars - 1], total),
  }));
  return { total, buckets };
}

export interface HomePoint {
  /** QR label; null = unlabelled QR codes and the business link. */
  label: string | null;
  ratings: number;
  /** One decimal. */
  avg: number;
}

/** QR points by number of ratings (ties: better average first). */
export function topPoints(rows: HomeRatingRow[], limit = 4): HomePoint[] {
  const map = new Map<string | null, { n: number; sum: number }>();
  for (const r of rows) {
    if (!r.rating || r.rating < 1) continue;
    const label = normalizeQrLabel(r.tableNumber);
    const cur = map.get(label) ?? { n: 0, sum: 0 };
    cur.n += 1;
    cur.sum += r.rating;
    map.set(label, cur);
  }
  return [...map.entries()]
    .map(([label, v]) => ({ label, ratings: v.n, avg: Math.round((v.sum / v.n) * 10) / 10 }))
    .sort((a, b) => b.ratings - a.ratings || b.avg - a.avg || (a.label ?? '').localeCompare(b.label ?? '', 'tr', { numeric: true }))
    .slice(0, limit);
}

export interface PlatformOpen {
  platform: string;
  count: number;
  share: number;
}

/** Review pages opened after rating, most opened first. */
export function platformOpens(rows: HomeRatingRow[]): { total: number; items: PlatformOpen[] } {
  const map = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    if (!openedReviewPage(r)) continue;
    total += 1;
    const key = (r.platform ?? '').trim().toLowerCase();
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  const items = [...map.entries()]
    .map(([platform, count]) => ({ platform, count, share: pct(count, total) }))
    .sort((a, b) => b.count - a.count || a.platform.localeCompare(b.platform));
  return { total, items };
}
