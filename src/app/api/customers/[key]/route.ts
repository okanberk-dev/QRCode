import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { hasPermission } from '@/lib/rbac';
import { getScopedRestaurantIds } from '@/lib/panel-access';
import { computeDaysSinceLastVisit, computeSegment, isCustomerSegment } from '@/lib/customers';
import { withServerTiming } from '@/lib/server-timing';

// One customer of the owner's list, with everything they wrote (the detail
// panel of /dashboard/customers). The key is "<business id>|<contact>", the
// contact being the lower-case e-mail or the phone number; the business must
// be in the viewer's scope.

const MAX_FEEDBACKS = 50;

async function handleGET(req: NextRequest, context: { params: Promise<{ key: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 });

  // Admin accounts need the same `customers:read` grant as
  // /api/admin/customers; without it a restaurant-scoped manager could read
  // customers through this owner endpoint. Superadmins (null scope) use the
  // admin endpoint.
  if (actor.source === 'admin' && !(await hasPermission(actor.id, 'customers', 'read'))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const scopedIds = await getScopedRestaurantIds(actor);
  if (scopedIds === null) return NextResponse.json({ error: 'Yetkisiz' }, { status: 403 });

  const decoded = decodeURIComponent((await context.params).key);
  const pipe = decoded.indexOf('|');
  const restaurantId = pipe === -1 ? '' : decoded.slice(0, pipe);
  const contactKey = pipe === -1 ? '' : decoded.slice(pipe + 1).trim();
  if (!restaurantId || !contactKey || !scopedIds.includes(restaurantId)) {
    return NextResponse.json({ error: 'Bulunamadı' }, { status: 404 });
  }

  // Same rule as the list: consent given, matched by e-mail or phone.
  const where = {
    restaurantId,
    hasKvkkConsent: true,
    OR: [{ email: { equals: contactKey, mode: 'insensitive' as const } }, { phone: contactKey }],
  };

  try {
    const [feedbacks, restaurant, totals, override] = await prisma.$transaction([
      prisma.feedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: MAX_FEEDBACKS,
        select: {
          id: true,
          rating: true,
          comment: true,
          tableNumber: true,
          createdAt: true,
          name: true,
          email: true,
          phone: true,
          _count: { select: { replies: true } },
        },
      }),
      prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true } }),
      prisma.feedback.aggregate({
        where,
        _count: { _all: true },
        _avg: { rating: true },
        _min: { createdAt: true },
        _max: { createdAt: true },
      }),
      prisma.customerSegmentOverride.findUnique({
        where: { restaurantId_contactKey: { restaurantId, contactKey } },
        select: { manualSegment: true },
      }),
    ]);
    if (feedbacks.length === 0) return NextResponse.json({ error: 'Bulunamadı' }, { status: 404 });

    // The newest filled-in value of each: people correct their name over time.
    const latest = (field: 'name' | 'email' | 'phone') => feedbacks.find((f) => f[field]?.trim())?.[field] ?? null;
    const ratings = totals._count._all;
    const avgRating = totals._avg.rating;
    const lastAt = totals._max.createdAt;

    return NextResponse.json(
      {
        customer: {
          name: latest('name'),
          email: latest('email'),
          phone: latest('phone'),
          restaurantName: restaurant?.name ?? null,
        },
        stats: {
          ratings,
          avgRating,
          firstAt: totals._min.createdAt?.toISOString() ?? null,
          lastAt: lastAt?.toISOString() ?? null,
          truncated: ratings > MAX_FEEDBACKS,
          // The group the owner picked by hand wins, as in the list.
          segment: isCustomerSegment(override?.manualSegment)
            ? override.manualSegment
            : computeSegment({ visits: ratings, avgRating, daysSinceLastVisit: computeDaysSinceLastVisit(lastAt) }),
        },
        feedbacks: feedbacks.map((f) => ({
          id: f.id,
          rating: f.rating,
          comment: f.comment,
          tableNumber: f.tableNumber,
          createdAt: f.createdAt.toISOString(),
          replied: f._count.replies > 0,
        })),
      },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    console.error('[OWNER_CUSTOMER_DETAIL_GET]', { restaurantId, error });
    return NextResponse.json({ error: 'Müşteri detayı getirilemedi' }, { status: 500 });
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
