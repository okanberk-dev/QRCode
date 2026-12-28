import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant } from '@/lib/panel-access';
import { readAll } from '@/lib/db-batch';
import { OPENED_REVIEW_PAGE } from '@/lib/feedback-metrics';
import { lastDaysWindow } from '@/lib/period-window';
import { buildQrPerformance, parseQrPerformanceDays } from '@/lib/qr-performance';
import { withServerTiming } from '@/lib/server-timing';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export const dynamic = 'force-dynamic';

/**
 * QR point report: per QR label, scans (`qr_scans`) and ratings
 * (`feedback`) in the last 7 / 30 / 90 days, plus the labels of the QR
 * codes created in the panel so an unscanned one shows up. Read access
 * (viewers included); no personal data leaves the route — only counts.
 */
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 401 });

  const { id } = await params;
  if (!(await canAccessRestaurant(actor, id))) {
    return NextResponse.json({ error: 'Yetkisiz erişim' }, { status: 403 });
  }

  const days = parseQrPerformanceDays(new URL(req.url).searchParams.get('days'));
  // The same calendar days as home and analytics count (lib/period-window.ts).
  const since = lastDaysWindow(days, new Date(), resolveDisplayTimeZone()).start;
  const feedbackWhere = { restaurantId: id, createdAt: { gte: since } };

  try {
    const [scans, ratings, redirects, lows, created] = await readAll([
      prisma.qrScan.groupBy({
        by: ['tableNumber'],
        where: feedbackWhere,
        _count: { _all: true },
        _max: { createdAt: true },
      }),
      prisma.feedback.groupBy({
        by: ['tableNumber'],
        where: feedbackWhere,
        _count: { _all: true },
        _avg: { rating: true },
      }),
      prisma.feedback.groupBy({
        by: ['tableNumber'],
        where: { ...feedbackWhere, ...OPENED_REVIEW_PAGE },
        _count: { _all: true },
      }),
      prisma.feedback.groupBy({
        by: ['tableNumber'],
        where: { ...feedbackWhere, rating: { lte: 3 } },
        _count: { _all: true },
      }),
      prisma.qrGeneration.findMany({
        where: { restaurantId: id, type: 'feedback' },
        select: { tableNumber: true },
        distinct: ['tableNumber'],
        take: 500,
      }),
    ] as const);

    const report = buildQrPerformance({
      scans: scans.map((g) => ({ label: g.tableNumber, count: g._count._all, lastAt: g._max.createdAt })),
      ratings: ratings.map((g) => ({ label: g.tableNumber, count: g._count._all, avg: g._avg.rating })),
      redirects: redirects.map((g) => ({ label: g.tableNumber, count: g._count._all })),
      lows: lows.map((g) => ({ label: g.tableNumber, count: g._count._all })),
      createdLabels: created.map((row) => row.tableNumber),
    });

    return NextResponse.json(
      { days, since: since.toISOString(), ...report },
      { headers: { 'Cache-Control': 'private, s-maxage=30, stale-while-revalidate=120' } },
    );
  } catch (error) {
    console.error('[qr performance] failed', {
      restaurantId: id,
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return NextResponse.json({ error: 'QR raporu alınamadı' }, { status: 500 });
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
