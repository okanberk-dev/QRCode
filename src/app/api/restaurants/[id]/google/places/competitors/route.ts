import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant } from '@/lib/panel-access';
import { ApiErrors } from '@/lib/api-errors';
import { rateLimit } from '@/lib/rate-limit';
import { prisma } from '@/lib/prisma';
import { googlePlacesConfigured } from '@/lib/google-business';
import { resolveRestaurantPlaceId } from '@/lib/google-places';
import { reservePlacesBudget, reportPlacesFailure } from '@/lib/google-places-budget';
import {
  COMPETITOR_RADIUS_M,
  buildCompetitorComparison,
  fetchNearbyPlaces,
  fetchSelfDetails,
  pickCompetitorType,
  type CompetitorsResponse,
} from '@/lib/google-competitors';
import { detectSector } from '@/lib/sector-platforms';
import { timed, withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';
export const maxDuration = 20;

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function respond(body: CompetitorsResponse) {
  return NextResponse.json(body, { headers: NO_STORE });
}

/**
 * Nearby places of the same kind with their Google rating (CLAUDE.md §66).
 * POST because every run is two billed Google calls and only an explicit
 * button starts it. Places content is returned live with no-store and never
 * written anywhere (§5.1.2); only machine codes reach logs / Sentry.
 *
 * Always HTTP 200 for the expected states:
 *   ok | none | not_linked | unavailable | no_type | error (upstream | limit_*)
 */
async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return ApiErrors.unauthorized();

  const { id } = await params;
  if (!(await canAccessRestaurant(actor, id))) return ApiErrors.forbidden();

  try {
    const restaurant = await prisma.restaurant.findUnique({
      where: { id },
      select: { googlePlaceId: true, googleReviewUrl: true, category: true },
    });
    if (!restaurant) return ApiErrors.notFound('İşletme bulunamadı.');

    const base = { radiusM: COMPETITOR_RADIUS_M };
    if (!googlePlacesConfigured()) return respond({ ...base, state: 'unavailable' });
    const placeId = resolveRestaurantPlaceId(restaurant);
    if (!placeId) return respond({ ...base, state: 'not_linked' });

    // Soft burst limiter; the real ceiling is the daily Postgres counters.
    const burst = await rateLimit(`places-competitors:${id}`, 4, 10 * 60_000);
    if (!burst.allowed) {
      return respond({ ...base, state: 'error', error: { reason: 'upstream', retryAfterSeconds: burst.retryAfterSeconds } });
    }

    const detailsBudget = await reservePlacesBudget('details', { restaurantId: id });
    if (!detailsBudget.allowed) {
      return respond({
        ...base,
        state: 'error',
        error: { reason: detailsBudget.denied === 'scope' ? 'limit_restaurant' : 'limit_global' },
      });
    }
    const self = await timed('google', () => fetchSelfDetails(placeId));
    if (!self.ok) {
      reportPlacesFailure(self, 'details');
      return respond({ ...base, state: 'error', error: { reason: 'upstream' } });
    }

    const type = pickCompetitorType(self.primaryType, self.types, detectSector(restaurant.category));
    if (!self.location || !type) return respond({ ...base, state: 'no_type' });

    const searchBudget = await reservePlacesBudget('search', { restaurantId: id });
    if (!searchBudget.allowed) {
      return respond({
        ...base,
        state: 'error',
        error: { reason: searchBudget.denied === 'scope' ? 'limit_restaurant' : 'limit_global' },
      });
    }
    const nearby = await timed('google', () => fetchNearbyPlaces(self.location!, type));
    if (!nearby.ok) {
      reportPlacesFailure(nearby, 'search');
      return respond({ ...base, state: 'error', error: { reason: 'upstream' } });
    }

    const comparison = buildCompetitorComparison(self.self, nearby.places);
    return respond({ ...base, state: comparison.places.length > 0 ? 'ok' : 'none', comparison });
  } catch (error) {
    // PII-safe (§37.7) and no Places content (§5.1.2).
    console.error('[google competitors] failed', {
      restaurantId: id,
      errorName: error instanceof Error ? error.name : typeof error,
    });
    return ApiErrors.internalError('Google bilgileri alınamadı.');
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const POST = withServerTiming(handlePOST);
