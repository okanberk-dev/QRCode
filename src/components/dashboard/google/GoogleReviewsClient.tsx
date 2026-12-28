'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Building2, RefreshCw } from 'lucide-react';
import { AlertBanner, EmptyState, PageHeader } from '@/components/ui';
import { ReviewSourceSwitch } from '@/components/dashboard/feedbacks/ReviewSourceSwitch';
import type { Locale } from '@/lib/translations';
import type { InboxPage } from '@/components/dashboard/google/inbox/inbox-client';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { GoogleConnectFlashBanner } from '@/components/dashboard/google/GoogleConnectFlashBanner';
import { GoogleHealthCard } from '@/components/dashboard/google/GoogleHealthCard';
import { GoogleGoalCard } from '@/components/dashboard/google/GoogleGoalCard';
import { GoogleCompetitorsCard } from '@/components/dashboard/google/GoogleCompetitorsCard';
import { GoogleReplySection, type GoogleReplyState } from '@/components/dashboard/google/GoogleReplySection';
import { GoogleAccountRow, type GoogleStatusView } from '@/components/dashboard/google/GoogleAccountRow';
import {
  GoogleProfileBodySkeleton,
  GoogleReviewsBodySkeleton,
  RatingStripSkeleton,
} from '@/components/dashboard/google/GoogleReviewsSkeleton';
import { PlacesProfileSection } from '@/components/dashboard/google/PlacesProfileSection';
import { SampleReviews } from '@/components/dashboard/google/PlacesProfileCards';
import { formatBusinessSummary } from '@/components/dashboard/google/places-client';
import { googleAccountState } from '@/lib/google-account-state';
import {
  placesOptionState,
  resolveRestaurantPlaceId,
  type PlacesOptionState,
  type PlacesProfile,
  type PlacesSelectResponse,
} from '@/lib/google-places';

/** One business of the owner, as `/api/restaurants` lists it (the fields the Google page uses). */
export interface RestaurantRow {
  id: string;
  name: string;
  city?: string | null;
  address?: string | null;
  googlePlaceId?: string | null;
  googleReviewUrl?: string | null;
}

/**
 * Reply status + first inbox page of one business, prepared on the server
 * (§56). Used only when the client lands on that same business.
 */
export interface InitialGoogleData {
  restaurantId: string;
  status: unknown;
  inbox: InboxPage | null;
}

/**
 * One job per page:
 * - `profile` — Google İşletme Profili: find the business on Google, its
 *   rating, what its profile lacks, its health, goal and neighbours. Works
 *   without a Google sign-in.
 * - `reviews` (default) — Yorumlar → Google yorumları: the reviews. Connect the
 *   Google account here and answer them; until then the rating and the few
 *   sample reviews Google shares.
 */
export type GooglePageVariant = 'reviews' | 'profile';

export interface GoogleReviewsClientProps {
  variant?: GooglePageVariant;
  locale: Locale;
  /**
   * The owner's businesses, read on the server (the page passes them only for
   * a plain owner / team-member session). Undefined = fetch them here, as an
   * impersonating admin or an admin-only session must.
   */
  initialRestaurants?: RestaurantRow[];
  /** Server-known: false for a read-only team member. */
  canWrite?: boolean;
  /** Server-known: false when Places search is not set up. */
  placesConfigured?: boolean;
  initialGoogle?: InitialGoogleData | null;
}

export function GoogleReviewsClient({
  variant = 'reviews',
  locale,
  initialRestaurants,
  canWrite,
  placesConfigured,
  initialGoogle,
}: GoogleReviewsClientProps) {
  const isTr = locale === 'tr';
  const isProfilePage = variant === 'profile';

  const [restaurants, setRestaurants] = useState<RestaurantRow[]>(initialRestaurants ?? []);
  // Hydrated from the server: the list is already here. Otherwise it is
  // fetched once on mount (and again on "Tekrar dene").
  const [loadingInitial, setLoadingInitial] = useState(initialRestaurants === undefined);
  // §38.B Stage 122 — workspace fetch silent fail bug. Previously
  // `/api/restaurants?limit=50` 4xx/5xx left `restaurants=[]` without any UI
  // signal — the page stuck on a spinner with no recovery path. Surface the
  // fetch failure as an AlertBanner with retry CTA so owners can act instead
  // of staring at an empty page.
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [reloadWorkspaceKey, setReloadWorkspaceKey] = useState(0);
  // Businesses whose saved Google listing Google no longer finds (the status
  // line shows "Eşleşmedi" for them even though a Place ID is stored).
  const [notFoundIds, setNotFoundIds] = useState<Set<string>>(new Set());
  // "Next: …" jumps to the next unmatched business and focuses its search.
  const [focusSearchFor, setFocusSearchFor] = useState<string | null>(null);

  // The business on screen follows the owner shell's business switcher
  // (sidebar / mobile top bar): `?restaurantId` → remembered business →
  // first business, plus the `buaze:active-restaurant-change` event. The page
  // has no picker of its own (§49 — one switcher per screen). `select` is used
  // only by "Sıradaki: …" and writes back the same way, so the shell follows.
  const { activeId: activeRestaurantId, ready: selectionReady, select: selectRestaurant } =
    useActiveBusinessSelection(restaurants, null);

  // A switch made elsewhere (shell) never moves focus into the search field;
  // only "Sıradaki: …" does, for the business it opens.
  useEffect(() => {
    setFocusSearchFor((prev) => (prev && prev !== activeRestaurantId ? null : prev));
  }, [activeRestaurantId]);

  // The account section reports whether its first status request has settled
  // and where the account stands. Keyed by business so a stale report of the
  // previous business never reaches the next one.
  const [reply, setReply] = useState<GoogleReplyState & { id: string | null }>(() => {
    const status = initialGoogle?.status as GoogleStatusView | null | undefined;
    return status
      ? { id: initialGoogle!.restaurantId, settled: true, account: googleAccountState(status) }
      : { id: null, settled: false, account: null };
  });
  // The listing's live details (reviews page: the sample reviews under the account card).
  const [listing, setListing] = useState<{ id: string; profile: PlacesProfile | null } | null>(null);

  // The first run of the list effect below skips the request when the server
  // already sent the list.
  const skipFirstListFetchRef = useRef(initialRestaurants !== undefined);

  useEffect(() => {
    if (skipFirstListFetchRef.current) {
      skipFirstListFetchRef.current = false;
      return;
    }
    let cancelled = false;
    (async () => {
      setWorkspaceError(null);
      try {
        const res = await fetch('/api/restaurants?limit=50');
        if (cancelled) return;
        if (!res.ok) {
          // §38.B Stage 122 — surface non-2xx instead of silently leaving
          // `restaurants=[]`. Owner-safe copy only: no server text and no
          // HTTP codes.
          setWorkspaceError(
            isTr
              ? 'İşletme listesi alınamadı. Biraz sonra tekrar deneyin.'
              : "Couldn't load your businesses. Please try again shortly.",
          );
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        // An empty list (new account) falls through to the "no business"
        // empty state below.
        setRestaurants(Array.isArray(data?.data) ? data.data : []);
      } catch (err) {
        if (cancelled) return;
        console.error('[google-reviews] workspace fetch failed', {
          message: err instanceof Error ? err.message : 'unknown',
        });
        setWorkspaceError(
          isTr
            ? 'İşletme listesi alınamadı. Bağlantınızı kontrol edip tekrar deneyin.'
            : "Couldn't load your businesses. Check your connection and try again.",
        );
      } finally {
        if (!cancelled) setLoadingInitial(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isTr, reloadWorkspaceKey]);

  const activeRestaurant = useMemo(
    () => restaurants.find((r) => r.id === activeRestaurantId) ?? null,
    [restaurants, activeRestaurantId],
  );

  // Status words, computed from the list rows alone (pure, no server call);
  // "not found" overrides a stored Place ID that Google no longer knows.
  const optionStateOf = (r: RestaurantRow): PlacesOptionState => {
    const base = placesOptionState(r);
    return base === 'found' && notFoundIds.has(r.id) ? 'unmatched' : base;
  };
  const matchedCount = restaurants.filter((r) => optionStateOf(r) === 'found').length;
  // The next business without a Google listing, after the one on screen.
  const activeIndex = restaurants.findIndex((r) => r.id === activeRestaurantId);
  const nextUnmatched =
    [...restaurants.slice(activeIndex + 1), ...restaurants.slice(0, Math.max(0, activeIndex))].find(
      (r) => optionStateOf(r) !== 'found',
    ) ?? null;

  const handleLinked = (restaurantId: string, result: PlacesSelectResponse) => {
    setRestaurants((prev) =>
      prev.map((r) =>
        r.id === restaurantId
          ? {
              ...r,
              googlePlaceId: result.restaurant.googlePlaceId,
              googleReviewUrl: result.restaurant.googleReviewUrl,
            }
          : r,
      ),
    );
    setNotFoundIds((prev) => {
      if (!prev.has(restaurantId)) return prev;
      const next = new Set(prev);
      next.delete(restaurantId);
      return next;
    });
  };

  const handleProfileState = (restaurantId: string, state: 'found' | 'not_found') => {
    setNotFoundIds((prev) => {
      if (state === 'not_found' ? prev.has(restaurantId) : !prev.has(restaurantId)) return prev;
      const next = new Set(prev);
      if (state === 'not_found') next.add(restaurantId);
      else next.delete(restaurantId);
      return next;
    });
  };

  const lang = isTr ? 'tr' : 'en';
  const openBusiness = (id: string) => {
    setFocusSearchFor(id);
    selectRestaurant(id);
  };
  const serverStatus =
    activeRestaurant && initialGoogle?.restaurantId === activeRestaurant.id
      ? (initialGoogle.status as GoogleStatusView | null)
      : null;

  const replySettled = Boolean(activeRestaurant && reply.id === activeRestaurant.id && reply.settled);
  const account = replySettled ? reply.account : null;
  const matched = Boolean(activeRestaurant && optionStateOf(activeRestaurant) === 'found');
  const profile = activeRestaurant && listing?.id === activeRestaurant.id ? listing.profile : null;
  // First things first: without a listing the page only asks for it. The
  // account card follows once it is picked, or right away when search is off
  // or the owner has already signed in (choosing the location also sets it).
  const findFirst =
    !matched && placesConfigured !== false && account !== 'ready' && account !== 'pick_location';

  const profileSection = (view: GooglePageVariant) =>
    activeRestaurant ? (
      <PlacesProfileSection
        key={`profile-${activeRestaurant.id}`}
        view={view}
        restaurant={activeRestaurant}
        restaurants={restaurants}
        locale={locale}
        canWrite={canWrite}
        placesConfigured={placesConfigured}
        onLinked={(result) => handleLinked(activeRestaurant.id, result)}
        onProfileState={handleProfileState}
        onSwitchBusiness={openBusiness}
        focusSearch={focusSearchFor === activeRestaurant.id}
        onProfile={(next) => setListing({ id: activeRestaurant.id, profile: next })}
        accountRow={
          view === 'profile' ? (
            <GoogleAccountRow initialStatus={serverStatus} restaurantId={activeRestaurant.id} locale={lang} />
          ) : undefined
        }
        below={
          view === 'profile' ? (
            <GoogleGoalCard restaurant={activeRestaurant} locale={lang} canWrite={canWrite !== false} />
          ) : undefined
        }
      />
    ) : null;

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      {/* §38 audit Fix #1 — connect button returnTo bu sayfa, callback
          ?google=connected|state-*|token-* status'lerini yakalar. */}
      <GoogleConnectFlashBanner locale={locale} />
      {isProfilePage ? (
        <PageHeader
          crumb={isTr ? 'Google İşletme Profili' : 'Google Business Profile'}
          title={isTr ? 'Google İşletme Profili' : 'Google Business Profile'}
          description={
            isTr
              ? "İşletmeniz Google'da nasıl görünüyor, profilinizde ne eksik."
              : 'How your business looks on Google, and what your profile is missing.'
          }
        />
      ) : (
        <div>
          <PageHeader
            className="!mb-4"
            crumb={isTr ? 'Yorumlar' : 'Reviews'}
            title={isTr ? 'Yorumlar' : 'Reviews'}
            description={
              isTr
                ? 'Google yorumlarınızı okuyun ve yanıtlayın.'
                : 'Read and answer your Google reviews.'
            }
          />
          <ReviewSourceSwitch locale={isTr ? 'tr' : 'en'} active="google" restaurantId={activeRestaurantId} />
        </div>
      )}

      {workspaceError ? (
        // §38.B Stage 122 — `/api/restaurants?limit=50` fail. Previously
        // silent (spinner stuck forever); now surfaces with retry CTA so
        // the owner can recover without reloading the whole page.
        <div className="space-y-4">
          <AlertBanner kind="danger">{workspaceError}</AlertBanner>
          <button
            type="button"
            className="bz-btn-ghost min-h-11"
            onClick={() => setReloadWorkspaceKey((n) => n + 1)}
          >
            <RefreshCw size={13} aria-hidden="true" />
            {isTr ? 'Tekrar dene' : 'Try again'}
          </button>
        </div>
      ) : loadingInitial || (restaurants.length > 0 && (!selectionReady || !activeRestaurant)) ? (
        // Same flat skeleton as `loading.tsx` (identical geometry, no spinner):
        // the route fallback → client transition is not a second skeleton.
        isProfilePage ? <GoogleProfileBodySkeleton /> : <GoogleReviewsBodySkeleton />
      ) : restaurants.length === 0 ? (
        <EmptyState
          icon={<Building2 size={22} aria-hidden="true" />}
          title={isTr ? 'Henüz işletme yok' : 'No business yet'}
          body={
            isTr
              ? 'Google puanınızı ve yorumlarınızı görmek için önce bir işletme ekleyin.'
              : 'Add a business first to see its Google rating and reviews.'
          }
          action={
            <Link href={`/${locale}/dashboard/restaurants/new`} className="bz-btn-primary min-h-11">
              {isTr ? 'İşletme ekle' : 'Add a business'}
            </Link>
          }
        />
      ) : (
        <>
          {isProfilePage && activeRestaurant && (
            <>
              {/* Owners with several businesses, only while one still has no
                  Google listing (§49: the shell's switcher picks the business). */}
              {placesConfigured !== false && matchedCount < restaurants.length && restaurants.length > 1 && (
                <p className="flex flex-wrap items-center gap-x-3 text-[14px] text-pn-muted">
                  {formatBusinessSummary(matchedCount, restaurants.length, locale)}
                  {nextUnmatched && nextUnmatched.id !== activeRestaurant.id && (
                    <button
                      type="button"
                      onClick={() => openBusiness(nextUnmatched.id)}
                      className="inline-flex min-h-11 items-center font-medium text-pn-ink underline underline-offset-2"
                    >
                      {isTr ? `Sıradaki: ${nextUnmatched.name}` : `Next: ${nextUnmatched.name}`}
                    </button>
                  )}
                </p>
              )}
              {profileSection('profile')}
              {/* Until a listing is picked the page only asks for it. */}
              {matched && (
                <>
                  <GoogleHealthCard key={`health-${activeRestaurant.id}`} restaurant={activeRestaurant} locale={lang} />
                  {/* Same-kind places within 1.5 km (§66): button-only, live, never stored. */}
                  <GoogleCompetitorsCard
                    key={`competitors-${activeRestaurant.id}`}
                    restaurant={activeRestaurant}
                    locale={lang}
                  />
                </>
              )}
            </>
          )}

          {/* Reviews: the listing's rating until the inbox is open (it carries
              its own summary), the account, then Google's few sample reviews.
              Until the account state settles a skeleton holds the strip's
              place, so no billed Places call is made for something the inbox
              would replace a moment later. */}
          {!isProfilePage && activeRestaurant && (
            <>
              {!replySettled ? <RatingStripSkeleton /> : account !== 'ready' && profileSection('reviews')}
              <GoogleReplySection
                key={`reply-${activeRestaurant.id}`}
                restaurantId={activeRestaurant.id}
                restaurantName={activeRestaurant.name}
                placeId={resolveRestaurantPlaceId(activeRestaurant)}
                locale={lang}
                canWrite={canWrite}
                hidden={replySettled && findFirst}
                initialData={
                  initialGoogle && initialGoogle.restaurantId === activeRestaurant.id ? initialGoogle : null
                }
                onReplyState={(id, next) =>
                  setReply((prev) =>
                    prev.id === id && prev.settled === next.settled && prev.account === next.account ? prev : { id, ...next },
                  )
                }
              />
              {replySettled && account !== 'ready' && profile && <SampleReviews profile={profile} locale={lang} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
