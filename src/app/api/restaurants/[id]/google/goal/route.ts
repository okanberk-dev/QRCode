import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant, canWriteRestaurant } from '@/lib/panel-access';
import { ApiErrors } from '@/lib/api-errors';
import { validateBody } from '@/lib/api/validate';
import { writePanelAuditLog } from '@/lib/audit-log';
import { readAll } from '@/lib/db-batch';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { GOAL_MAX, GOAL_MIN, PACE_WINDOW_DAYS, readRatingGoal, type GoalResponse } from '@/lib/google-goal';
import { withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

const DAY_MS = 86_400_000;
const NO_STORE = { 'Cache-Control': 'private, no-store' };

const Body = z.object({ goal: z.number().min(GOAL_MIN).max(GOAL_MAX).nullable() }).strict();

/** Google rating goal of one business (src/lib/google-goal.ts). */
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return ApiErrors.unauthorized();
  const { id } = await params;
  if (!(await canAccessRestaurant(actor, id))) return ApiErrors.forbidden();

  const row = await prisma.restaurant.findUnique({
    where: { id },
    select: { googleRatingGoal: true, googleReviewManagementEnabled: true },
  });
  if (!row) return ApiErrors.notFound();

  const now = Date.now();
  // Only the business's own Business Profile reviews (§54); Places is read by
  // the page itself and never stored.
  const [all, recent, sent30] = await readAll([
    prisma.googleReview.aggregate({
      where: { restaurantId: id, rating: { gte: 1, lte: 5 } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
    prisma.googleReview.aggregate({
      where: {
        restaurantId: id,
        rating: { gte: 1, lte: 5 },
        createTime: { gte: new Date(now - PACE_WINDOW_DAYS * DAY_MS) },
      },
      _count: { _all: true },
      _avg: { rating: true },
    }),
    prisma.feedback.count({
      where: { restaurantId: id, redirected: true, platform: 'google', createdAt: { gte: new Date(now - 30 * DAY_MS) } },
    }),
  ]);

  const body: GoalResponse = {
    goal: readRatingGoal(row.googleRatingGoal),
    stored:
      row.googleReviewManagementEnabled && all._count._all > 0 && all._avg.rating !== null
        ? {
            average: all._avg.rating,
            count: all._count._all,
            recent: { count: recent._count._all, average: recent._avg.rating },
          }
        : null,
    sent30,
  };
  return NextResponse.json(body, { headers: NO_STORE });
}

export const GET = withServerTiming(handleGET);

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return ApiErrors.unauthorized();
  const { id } = await params;
  if (!(await canWriteRestaurant(actor, id))) return ApiErrors.forbidden();

  const limit = await rateLimit(`google-goal:${actor.id}`, 20, 60_000);
  if (!limit.allowed) return ApiErrors.tooManyRequests(undefined, 'RATE_LIMITED', limit.retryAfterSeconds);

  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const goal = parsed.data.goal === null ? null : readRatingGoal(parsed.data.goal);

  const row = await prisma.restaurant.findUnique({ where: { id }, select: { googleRatingGoal: true } });
  if (!row) return ApiErrors.notFound();
  const before = readRatingGoal(row.googleRatingGoal);
  if (before !== goal) {
    await prisma.restaurant.update({ where: { id }, data: { googleRatingGoal: goal }, select: { id: true } });
    await writePanelAuditLog(actor, 'owner.google.goal.update', id, { before: { goal: before }, after: { goal } });
  }
  return NextResponse.json({ goal }, { headers: NO_STORE });
}
