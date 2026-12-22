import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireRestaurantAccess } from '@/lib/menu-access';
import {
  ANALYTICS_SOURCE_TYPES,
  buildUpsellInsights,
  classifyCategory,
  detectLowInterestProducts,
  type CategoryStat,
  type ProductStat,
} from '@/lib/analytics-heuristics';
import { dayKeyInZone, lastDaysWindow, shiftDayKey, type PeriodWindow } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

const RANGE_PRESETS = { '7d': 7, '30d': 30, '90d': 90 } as const;

// --- Time windows -----------------------------------------------------------

/**
 * Whole calendar days in the business's time zone, today included, like every
 * other report in the panel (src/lib/period-window.ts): the daily chart adds
 * up to the totals and "last 30 days" means the same thing everywhere.
 */
function resolveWindow(rangeParam: string | null, timeZone: string): { period: PeriodWindow | null; end: Date } {
  const now = new Date();
  if (rangeParam === 'all') return { period: null, end: now };
  const preset = rangeParam && Object.hasOwn(RANGE_PRESETS, rangeParam) ? (rangeParam as keyof typeof RANGE_PRESETS) : '30d';
  const period = lastDaysWindow(RANGE_PRESETS[preset], now, timeZone);
  return { period, end: period.end };
}

/** Keep a ratio inside 0..1 (see the note where it is used). */
function clampRate(rate: number): number {
  if (!Number.isFinite(rate)) return 0;
  return Math.min(1, Math.max(0, rate));
}

// --- Handler ---------------------------------------------------------------

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const access = await requireRestaurantAccess(req, id);
  if (!access.ok) return access.res;

  const { searchParams } = new URL(req.url);
  const range = searchParams.get('range');
  const rawCategoryId = searchParams.get('categoryId') || undefined;
  const rawSourceType = searchParams.get('sourceType');
  const locale: 'tr' | 'en' = searchParams.get('locale') === 'en' ? 'en' : 'tr';

  const timeZone = resolveDisplayTimeZone();
  const { period, end } = resolveWindow(range, timeZone);

  // Base filter (time + source). Source applies to every event type;
  // category filter is applied separately below because menu_view has
  // no categoryId by design — filtering it here would zero out global views.
  const baseWhere: Prisma.MenuAnalyticsEventWhereInput = {
    restaurantId: id,
    ...(period ? { createdAt: { gte: period.start, lte: period.end } } : {}),
    ...(rawSourceType && (ANALYTICS_SOURCE_TYPES as readonly string[]).includes(rawSourceType)
      ? { sourceType: rawSourceType }
      : {}),
  };

  try {
    // Validate categoryId: silently drop if it doesn't belong to this restaurant.
    let categoryId: string | undefined;
    if (rawCategoryId) {
      const ok = await prisma.menuCategory.findFirst({
        where: { id: rawCategoryId, restaurantId: id, deletedAt: null },
        select: { id: true },
      });
      if (ok) categoryId = rawCategoryId;
    }
    const scopedWhere: Prisma.MenuAnalyticsEventWhereInput = {
      ...baseWhere,
      ...(categoryId ? { categoryId } : {}),
    };

    const [
      menuState,
      menuCategories,
      menuItems,
      menuViewCount,
      upsellCount,
      scopedEventsByType,
      viewsByCategory,
      clicksByCategory,
      productViews,
      productClicks,
    ] = await prisma.$transaction([
      // Publish state, so an empty report can tell "menu is still a draft" from
      // "nobody has scanned yet".
      prisma.restaurant.findUnique({
        where: { id },
        select: { menuEnabled: true, menuPublished: true },
      }),
      prisma.menuCategory.findMany({
        where: { restaurantId: id, deletedAt: null },
        select: { id: true, name: true, sortOrder: true },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.menuItem.findMany({
        where: { restaurantId: id, deletedAt: null },
        select: { id: true, name: true, categoryId: true, imageUrl: true, priceCents: true, currency: true },
      }),
      // Global menu_view (never filtered by category — it has none).
      prisma.menuAnalyticsEvent.count({ where: { ...baseWhere, eventType: 'menu_view' } }),
      // Upsell clicks surface as a separate counter.
      prisma.menuAnalyticsEvent.count({ where: { ...scopedWhere, eventType: 'menu_upsell_click' } }),
      prisma.menuAnalyticsEvent.groupBy({
        by: ['eventType'],
        where: scopedWhere,
        _count: { _all: true },
      }),
      prisma.menuAnalyticsEvent.groupBy({
        by: ['categoryId'],
        where: { ...scopedWhere, eventType: 'menu_product_view' },
        _count: { _all: true },
      }),
      prisma.menuAnalyticsEvent.groupBy({
        by: ['categoryId'],
        where: { ...scopedWhere, eventType: 'menu_category_click' },
        _count: { _all: true },
      }),
      prisma.menuAnalyticsEvent.groupBy({
        by: ['productId'],
        where: { ...scopedWhere, eventType: 'menu_product_view' },
        _count: { _all: true },
      }),
      prisma.menuAnalyticsEvent.groupBy({
        by: ['productId'],
        where: { ...scopedWhere, eventType: 'menu_product_click' },
        _count: { _all: true },
      }),
    ]);

    // Overview totals
    const totalsByType: Record<string, number> = {};
    for (const row of scopedEventsByType) totalsByType[row.eventType] = row._count._all;

    const totalMenuViews = menuViewCount;
    const totalCategoryClicks = totalsByType.menu_category_click ?? 0;
    const totalProductViews = totalsByType.menu_product_view ?? 0;
    const totalProductClicks = totalsByType.menu_product_click ?? 0;
    const totalUpsellClicks = upsellCount;
    // A guest's views and taps are de-duplicated over different windows (view
    // 5 min, tap 1 min), so taps can outnumber views — a "rate" above 100 %
    // is meaningless to an owner. Cap every ratio at 1.
    const productClickRate = clampRate(totalProductViews > 0 ? totalProductClicks / totalProductViews : 0);

    // The same period just before, with the same filters. The page words the
    // change itself (describeChange), so the raw counts go out.
    let previous: null | {
      menuViews: number;
      productViews: number;
      productClicks: number;
      productClickRate: number | null;
    } = null;
    if (period) {
      const prevBase: Prisma.MenuAnalyticsEventWhereInput = {
        ...baseWhere,
        createdAt: { gte: period.prevStart, lte: period.prevEnd },
      };
      const prevScoped: Prisma.MenuAnalyticsEventWhereInput = { ...prevBase, ...(categoryId ? { categoryId } : {}) };
      const [prevMenuViews, prevEvents] = await prisma.$transaction([
        prisma.menuAnalyticsEvent.count({ where: { ...prevBase, eventType: 'menu_view' } }),
        prisma.menuAnalyticsEvent.groupBy({ by: ['eventType'], where: prevScoped, _count: { _all: true } }),
      ]);
      const prevTotals: Record<string, number> = {};
      for (const row of prevEvents) prevTotals[row.eventType] = row._count._all;
      const prevViews = prevTotals.menu_product_view ?? 0;
      const prevClicks = prevTotals.menu_product_click ?? 0;
      previous = {
        menuViews: prevMenuViews,
        productViews: prevViews,
        productClicks: prevClicks,
        // A rate only when there were views to form it from.
        productClickRate: prevViews > 0 ? clampRate(prevClicks / prevViews) : null,
      };
    }

    // Trend: daily series (only for a period with a start).
    // Respects both categoryId and sourceType filters to stay in sync with the overview.
    let trend: { date: string; menuViews: number; productClicks: number }[] = [];
    if (period) {
      const raw = await prisma.$queryRaw<{ day: string; event_type: string; cnt: bigint }[]>`
        SELECT to_char("created_at" AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone}, 'YYYY-MM-DD') AS "day", "event_type", COUNT(*) AS cnt
        FROM "menu_analytics_events"
        WHERE "restaurant_id" = ${id}
          AND "created_at" >= (${period.start}::timestamptz AT TIME ZONE 'UTC')
          AND "created_at" <= (${period.end}::timestamptz AT TIME ZONE 'UTC')
          AND "event_type" IN ('menu_view', 'menu_product_click')
          AND (
            "event_type" = 'menu_view'
            OR (${categoryId ? Prisma.sql`"category_id" = ${categoryId}` : Prisma.sql`TRUE`})
          )
          AND (${rawSourceType && (ANALYTICS_SOURCE_TYPES as readonly string[]).includes(rawSourceType)
            ? Prisma.sql`"source_type" = ${rawSourceType}`
            : Prisma.sql`TRUE`})
        GROUP BY 1, 2
      `;
      const byDate = new Map<string, { menuViews: number; productClicks: number }>();
      for (const row of raw) {
        const cell = byDate.get(row.day) ?? { menuViews: 0, productClicks: 0 };
        if (row.event_type === 'menu_view') cell.menuViews = Number(row.cnt);
        else cell.productClicks = Number(row.cnt);
        byDate.set(row.day, cell);
      }
      const today = dayKeyInZone(period.end, timeZone);
      trend = Array.from({ length: period.days }, (_, i) => {
        const date = shiftDayKey(today, i + 1 - period.days);
        return { date, ...(byDate.get(date) ?? { menuViews: 0, productClicks: 0 }) };
      });
    }

    // Product stats — each menu item gets views + clicks from filtered events.
    const categoryById = new Map(menuCategories.map((c) => [c.id, c]));
    const viewsByProduct = new Map<string, number>();
    for (const row of productViews) if (row.productId) viewsByProduct.set(row.productId, row._count._all);
    const clicksByProduct = new Map<string, number>();
    for (const row of productClicks) if (row.productId) clicksByProduct.set(row.productId, row._count._all);

    const productStats: ProductStat[] = menuItems.map((p) => ({
      productId: p.id,
      productName: p.name,
      categoryId: p.categoryId,
      categoryName: categoryById.get(p.categoryId)?.name ?? null,
      views: viewsByProduct.get(p.id) ?? 0,
      clicks: clicksByProduct.get(p.id) ?? 0,
    }));

    const topProducts = [...productStats]
      .filter((p) => p.views > 0)
      .sort((a, b) => b.views - a.views || b.clicks - a.clicks)
      .slice(0, 20);

    // Category stats — with engagement score for better sorting.
    const catViews = new Map<string, number>();
    for (const row of viewsByCategory) if (row.categoryId) catViews.set(row.categoryId, row._count._all);
    const catClicks = new Map<string, number>();
    for (const row of clicksByCategory) if (row.categoryId) catClicks.set(row.categoryId, row._count._all);
    const productClicksByCategory = new Map<string, number>();
    for (const p of productStats) {
      productClicksByCategory.set(p.categoryId ?? '', (productClicksByCategory.get(p.categoryId ?? '') ?? 0) + p.clicks);
    }
    const categoryStats: CategoryStat[] = menuCategories.map((c) => ({
      categoryId: c.id,
      categoryName: c.name,
      kind: classifyCategory(c.name),
      views: catViews.get(c.id) ?? 0,
      clicks: catClicks.get(c.id) ?? 0,
      productClicks: productClicksByCategory.get(c.id) ?? 0,
    }));

    // Sort by engagement score: category clicks weight 3x vs product view,
    // plus half weight for within-category product clicks (real engagement signal).
    const engagementScore = (c: CategoryStat) => c.clicks * 3 + c.views + c.productClicks * 2;
    const topCategories = [...categoryStats].sort((a, b) => engagementScore(b) - engagementScore(a)).slice(0, 10);

    // Heuristics layer
    const lowInterest = detectLowInterestProducts(productStats);
    const insights = buildUpsellInsights({ topProducts, categoryStats, locale });

    return NextResponse.json({
      range: range ?? '30d',
      window: { start: period?.start.toISOString() ?? null, end: end.toISOString() },
      overview: {
        totalMenuViews,
        totalProductViews,
        totalCategoryClicks,
        totalProductClicks,
        totalUpsellClicks,
        productClickRate,
      },
      previous,
      trend,
      topProducts: topProducts.map((p) => ({
        ...p,
        ctr: clampRate(p.views > 0 ? p.clicks / p.views : 0),
      })),
      topCategories,
      lowInterest,
      insights,
      categories: menuCategories.map((c) => ({ id: c.id, name: c.name })),
      menu: {
        enabled: menuState?.menuEnabled ?? false,
        published: menuState?.menuPublished ?? false,
      },
    });
  } catch (error) {
    console.error('[MenuAnalytics] aggregation error:', error);
    return NextResponse.json({ error: 'Analitik hesaplanamadı' }, { status: 500 });
  }
}
