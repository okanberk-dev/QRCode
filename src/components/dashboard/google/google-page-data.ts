/**
 * Server-side data of the two Google pages (Yorumlar → Google yorumları and
 * Google İşletme Profili). Both render `GoogleReviewsClient`; this reads, once
 * per request, what lets the client draw the page without a first round of
 * requests (CLAUDE.md §56): the owner's businesses, whether they may write,
 * whether Places search is set up, and the reply status + first inbox page of
 * the business the client will pick.
 *
 * Server only (cookies, Prisma). Cookie states (the dashboard layout already
 * gates auth, so the pages never redirect):
 *   - plain `user_token` (owner or team member)  → hydrate;
 *   - `admin_token` present (an admin session, or an admin impersonating an
 *     owner)                                      → nothing; the client
 *     fetches and the API layer resolves the acting user.
 * Any failure soft-fails to the client-fetch mode.
 */

import { cookies } from 'next/headers';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import {
  actorFromUserPayload,
  canAccessRestaurant,
  canWriteForUserPayload,
  getScopedRestaurantIdsForUserPayload,
} from '@/lib/panel-access';
import { loadGoogleBusinessStatus, replyInboxReady } from '@/lib/google-business-status';
import { loadGoogleInboxPage } from '@/lib/google-inbox-page';
import { DEFAULT_INBOX_FILTER } from '@/lib/google-review-inbox';
import { googlePlacesConfigured } from '@/lib/google-business';
import type { InitialGoogleData, RestaurantRow } from './GoogleReviewsClient';

export interface GooglePageData {
  /** Undefined = the client fetches the list (admin sessions, failures). */
  initialRestaurants: RestaurantRow[] | undefined;
  canWrite: boolean | undefined;
  placesConfigured: boolean | undefined;
  initialGoogle: InitialGoogleData | null;
}

const EMPTY: GooglePageData = {
  initialRestaurants: undefined,
  canWrite: undefined,
  placesConfigured: undefined,
  initialGoogle: null,
};

export async function loadGooglePageData(
  searchParams: Record<string, string | string[] | undefined>,
  logTag: string,
  /** The reviews page also gets the first inbox page; the profile page only the account status. */
  { withInbox }: { withInbox: boolean },
): Promise<GooglePageData> {
  const requestedId = typeof searchParams.restaurantId === 'string' ? searchParams.restaurantId : null;

  const cookieStore = await cookies();
  const userToken = cookieStore.get('user_token')?.value;
  const adminToken = cookieStore.get('admin_token')?.value;
  if (!userToken || adminToken) return EMPTY;

  try {
    const payload = await verifyJwt(userToken);
    const userId = typeof payload?.userId === 'string' ? payload.userId : null;
    if (!userId) return EMPTY;
    const tokenPayload = { userId, role: payload?.role, email: payload?.email };

    // Team members included — the same scope the API layer resolves
    // (CLAUDE.md §38.240); paused businesses are left out, as in the default
    // `/api/restaurants` list, so they cannot start billed calls.
    const scopedIds = await getScopedRestaurantIdsForUserPayload(tokenPayload);
    const initialRestaurants: RestaurantRow[] = await prisma.restaurant.findMany({
      where: { id: { in: scopedIds }, isActive: true },
      select: {
        id: true,
        name: true,
        city: true,
        address: true,
        googlePlaceId: true,
        googleReviewUrl: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const canWrite = await canWriteForUserPayload(tokenPayload);
    const placesConfigured = googlePlacesConfigured();

    // §56 — prepare what the page shows first (reply status + the first
    // inbox page with its counts) for the business the client will pick:
    // `?restaurantId` (the shell's links carry it), else the first one. The
    // client uses it only if it resolves the same business.
    let initialGoogle: InitialGoogleData | null = null;
    const target =
      initialRestaurants.find((r) => r.id === requestedId) ?? initialRestaurants[0] ?? null;
    const actor = actorFromUserPayload(tokenPayload);
    if (target && (await canAccessRestaurant(actor, target.id))) {
      const status = await loadGoogleBusinessStatus(actor, target.id);
      const inbox = withInbox && replyInboxReady(status)
        ? await loadGoogleInboxPage(target.id, DEFAULT_INBOX_FILTER, { limit: 20 })
        : null;
      initialGoogle = { restaurantId: target.id, status, inbox };
    }

    return { initialRestaurants, canWrite, placesConfigured, initialGoogle };
  } catch (error) {
    console.error(`[${logTag}] hydration failed`, {
      message: error instanceof Error ? error.message : 'unknown',
    });
    return EMPTY;
  }
}
