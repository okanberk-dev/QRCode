/**
 * Where a business stands with its Google *account* (the sign-in that brings
 * every review and lets the owner reply), as one word. Pure and client-safe;
 * Google İşletme Profili shows it as a row, Yorumlar → Google yorumları shows
 * the matching card (tests/google-account-state.test.ts).
 *
 * This is separate from the Google *listing* (Places): picking the listing
 * needs no sign-in and gives the rating, the profile check and the review link.
 */
import type { GoogleReplyAvailability } from '@/lib/google-places';

export type GoogleAccountState =
  /** Signed in and a location chosen: the reply inbox is open. */
  | 'ready'
  /** Signed in, the location of this business not chosen yet. */
  | 'pick_location'
  /** Not signed in; the owner can. */
  | 'connect'
  /** Google access is not open for this account yet. */
  | 'coming_soon'
  /** Not open for anyone right now (Google or the operator). */
  | 'unavailable'
  /** The review management switch of this business is off. */
  | 'plan_off'
  /** Google sign-in is not set up on this server. */
  | 'feature_off';

export interface GoogleAccountStatus {
  googleReviewManagementEnabled: boolean;
  oauthConfigured: boolean;
  connected: boolean;
  selectedLocation: unknown;
  /** Missing on an older server = `available`. */
  replyAvailability?: GoogleReplyAvailability;
}

export function googleAccountState(status: GoogleAccountStatus): GoogleAccountState {
  const availability = status.replyAvailability ?? 'available';
  if (!status.connected && availability !== 'available') {
    return availability === 'coming_soon' ? 'coming_soon' : 'unavailable';
  }
  if (!status.googleReviewManagementEnabled) return 'plan_off';
  if (!status.connected) return status.oauthConfigured ? 'connect' : 'feature_off';
  return status.selectedLocation ? 'ready' : 'pick_location';
}

/**
 * After the sign-in: the one location that is the listing the owner already
 * picked, or null when none (or more than one) carries the same Place ID. Only
 * an exact match is chosen for them; otherwise they pick from the list.
 */
export function locationForListing<T extends { placeId: string | null }>(
  locations: readonly T[],
  placeId: string | null,
): T | null {
  if (!placeId) return null;
  const same = locations.filter((l) => l.placeId === placeId);
  return same.length === 1 ? same[0] : null;
}
