'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { EmptyState, PageHeader } from '@/components/ui';
import ModuleTrialNote from '@/components/dashboard/plan/ModuleTrialNote';
import { ReviewSourceSwitch } from '@/components/dashboard/feedbacks/ReviewSourceSwitch';
import type { Locale } from '@/lib/translations';
import type { InboxPage } from '@/components/dashboard/google/inbox/inbox-client';
import { useActiveBusinessSelection } from '@/components/audits/useActiveBusinessSelection';
import { GoogleConnectFlashBanner } from '@/components/dashboard/google/GoogleConnectFlashBanner';
import { GoogleHealthCard } from '@/components/dashboard/google/GoogleHealthCard';
import { GoogleGoalCard } from '@/components/dashboard/google/GoogleGoalCard';
import { GoogleCompetitorsCard } from '@/components/dashboard/google/GoogleCompetitorsCard';
import { GoogleReplySection } from '@/components/dashboard/google/GoogleReplySection';
import { GoogleReviewsBodySkeleton, PlacesProfileSkeleton } from '@/components/dashboard/google/GoogleReviewsSkeleton';
import { PlacesProfileSection } from '@/components/dashboard/google/PlacesProfileSection';
import { formatBusinessSummary } from '@/components/dashboard/google/places-client';
import {
  placesOptionState,
  type PlacesOptionState,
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
 * `reviews` (default): Yorumlar → Google yorumları — the reply inbox is the
 * main view and the profile moves into its "Analiz" once replies are set up.
 * `profile`: Google İşletme Profili — "Google işletme sağlığı" first, then the
 * full profile (always shown in place) and the reply section; no review
 * source switch.
 */
export type GooglePageVariant = 'reviews' | 'profile';

/** Anchor of the profile section on the profile page (the health card links to its picker). */
const PROFILE_ANCHOR_ID = 'google-profile';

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

  // The reply region reports whether its first status request has settled and
  // whether the reply feature is fully set up. Keyed by business so a stale
  // report of the previous business never reaches the next one.
  const [replyState, setReplyState] = useState<{ id: string | null; settled: boolean; active: boolean; offered: boolean }>({
    id: null,
    settled: false,
    active: false,
    offered: false,
  });

  // Where the reply inbox puts its state line and its "…" menu: in this page's
  // head, so both Yorumlar pages have the same one.
  const [headState, setHeadState] = useState<HTMLElement | null>(null);
  const [headMenu, setHeadMenu] = useState<HTMLElement | null>(null);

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
              ? 'İşletme listesi alınamadı. Biraz sonra yeniden deneyin.'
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
            ? 'İşletme listesi alınamadı. Bağlantınızı kontrol edip yeniden deneyin.'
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
  // "X işletmeden …" asks the owner to pick Google profiles; when Google
  // search is known to be off that is impossible, so the line keeps only the
  // business name and its state.
  const showMatchSummary = placesConfigured !== false;
  const activeState = activeRestaurant ? optionStateOf(activeRestaurant) : null;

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

  const replySettled = Boolean(activeRestaurant && replyState.id === activeRestaurant.id && replyState.settled);
  const inboxActive = replySettled && replyState.active;
  // The profile page always shows the full profile in place: no compact
  // strip, and no waiting for the reply status (the profile never moves).
  const profileSection = activeRestaurant ? (
    <PlacesProfileSection
      key={`profile-${activeRestaurant.id}`}
      restaurant={activeRestaurant}
      restaurants={restaurants}
      locale={locale}
      oauthActive={isProfilePage ? false : inboxActive}
      statusLoaded={isProfilePage ? true : replySettled}
      canWrite={canWrite}
      placesConfigured={placesConfigured}
      onLinked={(result) => handleLinked(activeRestaurant.id, result)}
      onProfileState={handleProfileState}
      onSwitchBusiness={(id) => {
        setFocusSearchFor(id);
        selectRestaurant(id);
      }}
      focusSearch={focusSearchFor === activeRestaurant.id}
      replyAnchorId={replyState.offered ? 'google-reply' : null}
    />
  ) : null;

  // One line under the title, only when there is something to do: the business
  // on screen (named in the bar) or others of the owner are not matched yet.
  const matchLine =
    activeState && activeState !== 'found'
      ? isTr
        ? "Bu işletme Google'da henüz seçilmedi."
        : 'This business is not picked on Google yet.'
      : activeState && showMatchSummary && matchedCount < restaurants.length
        ? `${formatBusinessSummary(matchedCount, restaurants.length, locale)}.`
        : undefined;

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 pb-6 pt-5 sm:px-7 lg:pb-8 lg:pt-4">
      {/* §38 audit Fix #1 — connect button returnTo bu sayfa, callback
          ?google=connected|state-*|token-* status'lerini yakalar. */}
      <GoogleConnectFlashBanner locale={locale} />
      {isProfilePage ? (
        <PageHeader
          title={isTr ? 'Google İşletme Profili' : 'Google Business Profile'}
          subtitle={matchLine}
          description={
            matchLine
              ? undefined
              : isTr
                ? "Google'da neyi düzeltirseniz daha çok müşteri sizi bulur."
                : 'What to fix on Google so more customers find you.'
          }
        />
      ) : (
        <PageHeader
          className={inboxActive ? '!mb-0 pb-2 lg:pb-4' : ''}
          title={isTr ? 'Yorumlar' : 'Reviews'}
          badge={
            <ReviewSourceSwitch locale={isTr ? 'tr' : 'en'} active="google" restaurantId={activeRestaurantId} />
          }
          subtitle={inboxActive ? <span ref={setHeadState} className="block min-h-[21px]" /> : matchLine}
          actions={inboxActive ? <span ref={setHeadMenu} className="contents" /> : undefined}
        />
      )}

      <div className="flex flex-col gap-3">
        {workspaceError ? (
          // §38.B Stage 122 — the business list could not be read: say so and
          // offer the retry, never an endless loading state.
          <section className="bz-card p-5 sm:p-6" role="alert">
            <p className="text-[15px] leading-[1.55] text-pn-ink">{workspaceError}</p>
            <button type="button" className="bz-btn mt-4" onClick={() => setReloadWorkspaceKey((n) => n + 1)}>
              {isTr ? 'Yeniden dene' : 'Try again'}
            </button>
          </section>
        ) : loadingInitial || (restaurants.length > 0 && (!selectionReady || !activeRestaurant)) ? (
          // Same flat skeleton as `loading.tsx` (identical geometry, no spinner):
          // the route fallback → client transition is not a second skeleton.
          <GoogleReviewsBodySkeleton withHealth={isProfilePage} />
        ) : restaurants.length === 0 ? (
          <EmptyState
            title={isTr ? 'Henüz işletmeniz yok' : 'No business yet'}
            body={
              isTr
                ? 'İşletmenizi ekleyince Google puanı ve yorumları burada görünür.'
                : 'Once you add it, its Google rating and reviews show up here.'
            }
            action={
              <Link href={`/${locale}/dashboard/restaurants/new`} className="bz-btn-primary">
                {isTr ? 'İşletme ekle' : 'Add a business'}
              </Link>
            }
          />
        ) : (
          <>
            {/* The profile section is mounted ONLY once the active business is
                resolved (never for a provisional one: each Details call is
                billed) and is keyed by it. §54 — once the reply inbox is set up
                the profile moves into the inbox's collapsible "Analiz" (mounted
                only when opened), so the inbox is the main view. Until the reply
                status settles a skeleton holds its place, so no billed call is
                made for a profile that would move a moment later. */}
            {isProfilePage && activeRestaurant && (
              <>
                <GoogleHealthCard
                  key={`health-${activeRestaurant.id}`}
                  restaurant={activeRestaurant}
                  locale={locale === 'en' ? 'en' : 'tr'}
                  pickerAnchorId={PROFILE_ANCHOR_ID}
                />
                <GoogleGoalCard
                  key={`goal-${activeRestaurant.id}`}
                  restaurant={activeRestaurant}
                  locale={locale === 'en' ? 'en' : 'tr'}
                  canWrite={canWrite !== false}
                />
                <div id={PROFILE_ANCHOR_ID} className="scroll-mt-24">
                  {profileSection}
                </div>
                {/* Same-kind places within 1.5 km (§66): button-only, live, never stored. */}
                <GoogleCompetitorsCard
                  key={`competitors-${activeRestaurant.id}`}
                  restaurant={activeRestaurant}
                  locale={locale === 'en' ? 'en' : 'tr'}
                />
              </>
            )}
            {!isProfilePage && activeRestaurant && !replySettled && <PlacesProfileSkeleton />}
            {!isProfilePage && activeRestaurant && replySettled && !inboxActive && profileSection}

            {activeRestaurant && (
              // Reviews page: connecting the account or picking the location is
              // the next step, so its card stands over the profile.
              <div className={!isProfilePage && replySettled && replyState.offered && !inboxActive ? 'order-first' : ''}>
                <GoogleReplySection
                  key={`reply-${activeRestaurant.id}`}
                  restaurantId={activeRestaurant.id}
                  restaurantName={activeRestaurant.name}
                  locale={locale}
                  canWrite={canWrite}
                  profileSlot={!isProfilePage && inboxActive ? profileSection : null}
                  returnPath={`/${locale}/dashboard/${isProfilePage ? 'google-profile' : 'google-reviews'}`}
                  showHealthCard={!isProfilePage}
                  headState={isProfilePage ? undefined : headState}
                  headMenu={isProfilePage ? undefined : headMenu}
                  initialData={
                    initialGoogle && initialGoogle.restaurantId === activeRestaurant.id ? initialGoogle : null
                  }
                  onReplyState={(id, state) => {
                    setReplyState((prev) =>
                      prev.id === id &&
                      prev.settled === state.settled &&
                      prev.active === state.active &&
                      prev.offered === state.offered
                        ? prev
                        : { id, settled: state.settled, active: state.active, offered: state.offered },
                    );
                  }}
                />
              </div>
            )}

            {/* During the trial: AI analytics is paid afterwards and how to keep it. */}
            {isProfilePage && activeRestaurant && (
              <ModuleTrialNote module="aiAnalytics" locale={locale === 'en' ? 'en' : 'tr'} className="pt-3" />
            )}
          </>
        )}
      </div>
    </div>
  );
}
