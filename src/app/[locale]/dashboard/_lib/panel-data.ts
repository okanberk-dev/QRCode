import { cache } from 'react';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getScopedRestaurantIdsForUserIdentity } from '@/lib/panel-access';

// Request-memoised reads shared by the owner dashboard layout and its pages
// (React `cache`, keyed by primitives). On a hard load the layout and the
// page render in the same request, so the signed-in user and the business
// list are read once instead of once per segment. Each request starts with
// an empty cache; nothing is shared between requests or users.

const PANEL_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  plan: true,
  trialEndsAt: true,
  createdAt: true,
  isActive: true,
  role: true,
} satisfies Prisma.UserSelect;

/**
 * The fields the layout and the pages read from the signed-in user. A page
 * that needs another column queries it itself rather than widening this.
 */
export const getPanelUser = cache(async (userId: string) =>
  prisma.user.findUnique({ where: { id: userId }, select: PANEL_USER_SELECT }),
);

// Union of the business columns the layout (shell switcher), the dashboard
// home, the analytics page and the account page render. Small scalar columns
// only — never the base64 logo / cover (CLAUDE.md §3).
const PANEL_RESTAURANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  category: true,
  primaryColor: true,
  isActive: true,
  menuEnabled: true,
  externalPlatformsEnabled: true,
  initialGoogleRating: true,
  currentGoogleRating: true,
  googleRatingGoal: true,
  aiAnalyticsEnabled: true,
  pulseAiEnabled: true,
  surveysEnabled: true,
  loyaltyEnabled: true,
  attendanceEnabled: true,
  googleReviewManagementEnabled: true,
  moduleOverrides: true,
  targetRating: true,
  googleReviewUrl: true,
  googleEnabled: true,
  _count: { select: { feedbacks: true } },
} satisfies Prisma.RestaurantSelect;

export type PanelRestaurant = Prisma.RestaurantGetPayload<{
  select: typeof PANEL_RESTAURANT_SELECT;
}>;

const panelRestaurantsForIdentity = cache(
  async (userId: string, role: string, email: string | null): Promise<PanelRestaurant[]> => {
    // Owner fast path: the owner's scope is exactly "every business with
    // userId = owner" (getScopedRestaurantIds), so one query replaces the
    // id-only scope query plus `id IN (...)`.
    if (role === 'restaurant_owner') {
      return prisma.restaurant.findMany({
        where: { userId },
        select: PANEL_RESTAURANT_SELECT,
        orderBy: { createdAt: 'asc' },
      });
    }
    const ids = await getScopedRestaurantIdsForUserIdentity(userId, role, email);
    if (!ids || ids.length === 0) return [];
    return prisma.restaurant.findMany({
      where: { id: { in: ids } },
      select: PANEL_RESTAURANT_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  },
);

/**
 * Every business this identity can see (team members: their assigned
 * subset), oldest first — the order the shell's switcher and the pages'
 * "first active business" default rely on. Returns a fresh array; the row
 * objects are shared within the request, so do not mutate them.
 */
export async function getPanelRestaurants(
  userId: string,
  role: string,
  email: string | null,
): Promise<PanelRestaurant[]> {
  return [...(await panelRestaurantsForIdentity(userId, role, email))];
}

const openStaffRequests = cache((ids: string) =>
  prisma.staffRequest.groupBy({
    by: ['restaurantId'],
    where: { restaurantId: { in: ids.split(',') }, status: 'open', staff: { archivedAt: null } },
    _count: { _all: true },
    _min: { createdAt: true },
  }),
);

/**
 * Leave and time corrections staff asked for and nobody has answered (§69),
 * per business, for the number in the menu and the row on the home page (one
 * query for both). Only where the staff hours module is on: with it off
 * nothing can be answered. Callers check who may see it.
 */
export async function getOpenStaffRequests(
  restaurants: ReadonlyArray<{ id: string; attendanceEnabled: boolean }>,
): Promise<Record<string, { count: number; oldestAt: Date | null }>> {
  const ids = restaurants.filter((restaurant) => restaurant.attendanceEnabled).map((restaurant) => restaurant.id);
  if (ids.length === 0) return {};
  const rows = await openStaffRequests(ids.sort().join(','));
  return Object.fromEntries(rows.map((row) => [row.restaurantId, { count: row._count._all, oldestAt: row._min.createdAt }]));
}

/**
 * Own surveys / audits of a workspace, for the menu (§57, feature-visibility).
 * Audits count the workspace's own templates and assignments (the 24 shared
 * starter templates do not count as use).
 */
export async function getToolUsage(restaurantIds: string[]): Promise<{ surveys: number; audits: number }> {
  if (restaurantIds.length === 0) return { surveys: 0, audits: 0 };
  const where = { restaurantId: { in: restaurantIds } };
  const [surveys, templates, assignments] = await Promise.all([
    prisma.survey.count({ where }),
    prisma.auditTemplate.count({ where }),
    prisma.auditAssignment.count({ where }),
  ]);
  return { surveys, audits: templates + assignments };
}
