import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { readAll } from '@/lib/db-batch';
import { actorFromUserPayload, getTeamMemberRole, resolveUserPayloadIdentity } from '@/lib/panel-access';
import { getOpenStaffRequests, getPanelRestaurants, getPanelUser } from './_lib/panel-data';
import { mapHomeFeedbackStats, type HomeFeedbackStatsRow } from './_lib/home-feedback-stats';
import { extractThemes, getCachedThemes } from '@/lib/analytics-themes';
import type { Metadata } from 'next';
import type { Locale } from '@/lib/translations';
import Link from 'next/link';
import ActivationChecklistCard from '@/components/dashboard/ActivationChecklistCard';
import { computeActivation, QR_IS_OUT_AT } from '@/lib/activation';
import ActivityFeed from '@/components/dashboard/ActivityFeed';
import ScopeDropdown from '@/components/dashboard/ScopeDropdown';
import RatingOverviewCard from '@/components/dashboard/home/RatingOverviewCard';
import WaitingCard, { type WaitingItem } from '@/components/dashboard/home/WaitingCard';
import TopicsCard from '@/components/dashboard/home/TopicsCard';
import FirstRunCard from '@/components/dashboard/home/FirstRunCard';
import WelcomeCard from '@/components/dashboard/home/WelcomeCard';
import { buildActivityFeed, oneLineQuote } from '@/lib/activity-feed';
import {
  DASHBOARD_SCOPE_TEXT,
  parseDashboardScope,
  periodTotals,
} from '@/lib/home-overview';
import { lastDaysWindow, yearToDateWindow } from '@/lib/period-window';
import { buildVolumeSeries } from '@/lib/volume-series';
import {
  NEEDS_REPLY,
  OPENED_REVIEW_PAGE,
  describeChange,
  describeRatingChange,
  metricInfo,
  metricLabel,
} from '@/lib/feedback-metrics';
import { normalizeQrLabel, qrPointLabel } from '@/lib/qr-performance';
import { defaultQrUrl } from '@/lib/onboarding/first-qr';
import { PageHeader } from '@/components/ui';
import { buildPendingTasks, formatRelative } from '@/lib/dashboard-tasks';
import { isSameDayInTimeZone, resolveDisplayTimeZone } from '@/lib/timezone';
import { OPEN_FORGOTTEN_MS } from '@/lib/attendance';
import SinceBuazeCard from '@/components/dashboard/SinceBuazeCard';
import ModulesHomeCard from '@/components/dashboard/modules/ModulesHomeCard';
import { PanelPushPrompt } from '@/components/dashboard/notifications/PanelPushControls';
import { loadModuleOverview } from '@/lib/module-overview-server';
import { readRatingGoal } from '@/lib/google-goal';
import { buildSinceBuaze } from '@/lib/since-buaze';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: locale === 'tr' ? 'Panel' : 'Dashboard',
    robots: { index: false, follow: false },
  };
}

export const dynamic = 'force-dynamic';

/** Rows of "Son hareketler"; the rest is one tap away in the inbox. */
const RECENT_EVENTS = 6;

function isExpectedNavigationError(error: unknown) {
  const digest = (error as { digest?: unknown })?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_');
}

export default async function DashboardPage(props: {
  params: Promise<{ locale: Locale }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    return await renderDashboardPage(props);
  } catch (error) {
    if (!isExpectedNavigationError(error)) {
      const message = error instanceof Error ? error.message : String(error);
      const stack = error instanceof Error ? error.stack : undefined;
      console.error('[DashboardPage] Server render failed', { message, stack });
    }
    throw error;
  }
}

async function renderDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const isTr = locale === 'tr';

  // The period of the main card (?scope=, default the last 30 days): the
  // average, the counts and the chart.
  const sp = searchParams ? await searchParams : {};
  const scope = parseDashboardScope(sp.scope);

  // Auth check
  const cookieStore = await cookies();
  const token = cookieStore.get('user_token')?.value;
  if (!token) redirect(`/${locale}/auth/login`);

  const payload = await verifyJwt(token);
  if (!payload) redirect(`/${locale}/auth/login`);

  // User + the businesses this account can see. Same scope + order as the
  // dashboard layout (getScopedRestaurantIds, createdAt asc), so team members
  // get their assigned businesses instead of an empty dashboard (§38.240).
  // Both reads are request-memoised (React cache): on a hard load the layout
  // has already run them, so the page reuses the result.
  const identity = resolveUserPayloadIdentity({
    userId: payload.userId as string,
    role: payload.role,
    email: payload.email,
  });
  // Paid modules card (owners only): server data so the card does not pop
  // in after load (§40.10). Started now, awaited where the card renders.
  const modulesOverview =
    identity.role === 'restaurant_owner'
      ? loadModuleOverview({ ownerId: identity.userId, role: 'owner', locale: locale === 'en' ? 'en' : 'tr' }).catch(
          (error: unknown) => {
            console.error('[dashboard] module overview failed', {
              message: error instanceof Error ? error.message : String(error),
            });
            return undefined;
          },
        )
      : Promise.resolve(undefined);
  const userRow = await getPanelUser(identity.userId);
  if (!userRow) redirect(`/${locale}/auth/login`);
  // Includes `aiAnalyticsEnabled` (§5.2 — admin master flag; AI tema
  // çıkarımı bu flag kapalıyken çalışmamalı) and the activation fields.
  const scopedRestaurants = await getPanelRestaurants(
    identity.userId,
    identity.role,
    identity.email,
  );
  const user = { ...userRow, restaurants: scopedRestaurants };

  // The panel always works on one business. Without a valid ?restaurantId
  // this is the first active business — the one the shell selects (and labels)
  // by default — not "every business", which showed totals for all of them
  // under the first business's name until the shell rewrote the URL.
  const ownedRestaurantIds = user.restaurants.map((r) => r.id);
  const selectedRestaurantId =
    typeof sp.restaurantId === 'string' && ownedRestaurantIds.includes(sp.restaurantId)
      ? sp.restaurantId
      : user.restaurants.find((restaurant) => restaurant.isActive)?.id ?? null;
  const restIds = selectedRestaurantId ? [selectedRestaurantId] : ownedRestaurantIds;
  const selectedRestaurant = selectedRestaurantId
    ? user.restaurants.find((restaurant) => restaurant.id === selectedRestaurantId) ?? null
    : null;
  const restIdIn = { in: restIds };

  // The selected period and the one before it (the change pills compare the
  // two), in whole calendar days of the business's time zone: the same
  // numbers as analytics and the QR page (lib/period-window.ts).
  const now = Date.now();
  const nowDate = new Date(now);
  const displayTz = resolveDisplayTimeZone();
  const period =
    scope === 'ytd'
      ? yearToDateWindow(nowDate, displayTz)
      : lastDaysWindow(scope === '7d' ? 7 : scope === '90d' ? 90 : 30, nowDate, displayTz);

  // ---- Reads ----
  // Bounded parallel (readAll, CLAUDE.md §14.1): at most five statements at
  // a time. Setup checklist: the selected business, else the first one. Both
  // are in `restIds`, so its rating total comes from the per-business
  // groupBy below and its profile fields from the business list.
  const activationTarget = selectedRestaurant ?? user.restaurants[0] ?? null;
  const googleCheckSince = new Date(now - 24 * 3600 * 1000);

  // Four small counts in one raw statement instead of four round trips, each
  // with the exact filter its Prisma query would have. Mapping:
  // ./_lib/home-feedback-stats.ts. The date parameter is compared as UTC
  // wall-clock (`::timestamptz AT TIME ZONE 'UTC'`), the way Prisma binds
  // dates against these `timestamp(3)` columns, whatever the session time
  // zone. An account without a business in scope gets no row (`IN ()` is a
  // syntax error).
  const homeStatsQuery =
    restIds.length > 0
      ? prisma.$queryRaw<HomeFeedbackStatsRow[]>(Prisma.sql`
          SELECT
            (
              -- §58: only feedback that can get a reply (customer e-mail)
              -- is waiting.
              SELECT COUNT(*)::bigint
              FROM feedback f
              WHERE f.restaurant_id IN (${Prisma.join(restIds)})
                AND f.rating <= 3
                AND f.redirected = FALSE
                AND NULLIF(btrim(f.email), '') IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM feedback_replies r WHERE r.feedback_id = f.id)
            ) AS unreplied_count,
            (
              -- The "Kayıp" group of the customers page (computeSegment):
              -- floor(days) > 90 means 91 full days.
              SELECT COUNT(*)::bigint FROM (
                SELECT
                  f.restaurant_id,
                  COALESCE(NULLIF(LOWER(TRIM(f.email)), ''), NULLIF(TRIM(f.phone), '')) AS contact_key
                FROM feedback f
                WHERE f.has_kvkk_consent = TRUE
                  AND f.restaurant_id IN (${Prisma.join(restIds)})
                  AND COALESCE(NULLIF(LOWER(TRIM(f.email)), ''), NULLIF(TRIM(f.phone), ''))
                      IS NOT NULL
                GROUP BY 1, 2
                HAVING MAX(f.created_at) <= NOW() - INTERVAL '91 days'
                  AND COUNT(*) >= 2
              ) gone
              WHERE NOT EXISTS (
                SELECT 1 FROM customer_archives a
                WHERE a.restaurant_id = gone.restaurant_id AND a.contact_key = gone.contact_key
              )
            ) AS churned_customers,
            (
              SELECT COUNT(*)::bigint
              FROM qr_generations q
              WHERE q.restaurant_id = ${activationTarget?.id ?? null}
            ) AS activation_qr_count,
            (
              SELECT MAX(p.checked_at)
              FROM platform_link_checks p
              WHERE p.restaurant_id IN (${Prisma.join(restIds)})
                AND p.provider = 'google'
                AND p.ok = FALSE
                AND p.checked_at >= (${googleCheckSince}::timestamptz AT TIME ZONE 'UTC')
            ) AS google_failing_check_at
        `)
      : Promise.resolve([] as HomeFeedbackStatsRow[]);

  // The activation state row runs beside the main reads; its failure stays
  // soft (handled where it is used below).
  const activationStatePromise = activationTarget
    ? prisma.restaurantActivationState
        .findUnique({
          where: { restaurantId: activationTarget.id },
          select: { qrPrintedSharedAt: true, dismissedAt: true },
        })
        .then(
          (row) => ({ ok: true as const, row }),
          (error: unknown) => ({ ok: false as const, error }),
        )
    : null;

  const [
    latestFeedbacks,
    ratingCounts,
    prevAggregate,
    prevRedirects,
    prevFeedback,
    homeStatsRows,
    periodRows,
    waitingRows,
    recentReplies,
    themesFeedbacks,
  ] = await readAll([
    // "Son hareketler": what customers did, with their words and QR point.
    prisma.feedback.findMany({
      where: { restaurantId: restIdIn },
      orderBy: { createdAt: 'desc' },
      take: RECENT_EVENTS,
      select: {
        id: true,
        name: true,
        rating: true,
        platform: true,
        createdAt: true,
        restaurantId: true,
        hasKvkkConsent: true,
        redirected: true,
        comment: true,
        tableNumber: true,
      },
    }),
    // All-time count per business: the setup checklist and the first-visit card.
    prisma.feedback.groupBy({
      by: ['restaurantId'],
      where: { restaurantId: restIdIn },
      _count: { _all: true },
    }),
    // The window before the selected one (change pills).
    prisma.feedback.aggregate({
      where: { restaurantId: restIdIn, createdAt: { gte: period.prevStart, lte: period.prevEnd } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.feedback.count({
      where: { restaurantId: restIdIn, ...OPENED_REVIEW_PAGE, createdAt: { gte: period.prevStart, lte: period.prevEnd } },
    }),
    prisma.feedback.count({
      where: { restaurantId: restIdIn, redirected: false, createdAt: { gte: period.prevStart, lte: period.prevEnd } },
    }),
    homeStatsQuery,
    // Every rating of the selected window: today's line, the average, the
    // counts and the chart are all worked out from these rows (§58).
    prisma.feedback.findMany({
      where: { restaurantId: restIdIn, createdAt: { gte: period.start } },
      select: { createdAt: true, rating: true, redirected: true, platform: true, tableNumber: true },
    }),
    // "Sizi bekleyenler": newest first, the order the inbox opens in.
    prisma.feedback.findMany({
      where: { restaurantId: restIdIn, redirected: false, ...NEEDS_REPLY },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: { id: true, name: true, rating: true, comment: true, createdAt: true, tableNumber: true, hasKvkkConsent: true },
    }),
    prisma.feedbackReply.findMany({
      where: { feedback: { restaurantId: restIdIn } },
      orderBy: { createdAt: 'desc' },
      take: RECENT_EVENTS,
      select: {
        id: true,
        createdAt: true,
        source: true,
        body: true,
        authorUserId: true,
        feedback: { select: { id: true, name: true, rating: true, platform: true } },
      },
    }),
    // "Sık bahsedilen konular": the last 30 days of written feedback, the
    // input of extractThemes (it needs a minimum number of comments).
    prisma.feedback.findMany({
      where: {
        restaurantId: restIdIn,
        createdAt: { gte: new Date(now - 30 * 86400000) },
        comment: { not: null },
        redirected: false,
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
      // restaurantId: only businesses with AI analytics on feed the AI.
      select: { rating: true, comment: true, restaurantId: true },
    }),
  ]);
  const homeStats = mapHomeFeedbackStats(homeStatsRows[0]);
  // Staff (§68, §69), for those who may see hours: leave and time corrections
  // waiting for an answer (the menu reads the same numbers, so they cost no
  // query of their own) and who is at work right now.
  const teamRole = identity.role === 'team_member' ? await getTeamMemberRole(actorFromUserPayload(identity)) : 'owner';
  const seesHours = teamRole === 'owner' || teamRole === 'manager';
  const [openRequests, atWork] = seesHours
    ? await Promise.all([
        getOpenStaffRequests(user.restaurants),
        selectedRestaurant?.attendanceEnabled
          ? prisma.staffShift.count({
              where: {
                restaurantId: selectedRestaurant.id,
                outAt: null,
                inAt: { gt: new Date(now - OPEN_FORGOTTEN_MS) },
                NOT: { flags: { has: 'no_out' } },
                staff: { archivedAt: null },
              },
            })
          : 0,
      ])
    : [{}, 0];
  const staffRequests = Object.entries(openRequests)
    .filter(([id]) => restIds.includes(id))
    .map(([, open]) => open);

  // ---- The selected period ----
  const totals = periodTotals(periodRows);
  // Bars: one per day, one per week for long windows; days are cut in the
  // business's time zone (§46).
  const volumePoints = buildVolumeSeries(periodRows, {
    end: period.end,
    timeZone: displayTz,
    locale: isTr ? 'tr' : 'en',
    windowDays: period.days,
  });

  // ---- "Sık bahsedilen konular" ----
  // The page never waits for the AI: a cached result shows at once, a miss
  // is filled in the background for the next visit. Businesses with AI
  // analytics off (§5.2) are left out; with none left there is no call.
  const aiEnabledRestaurantIds = new Set(
    user.restaurants
      .filter((r) => r.aiAnalyticsEnabled && restIds.includes(r.id))
      .map((r) => r.id),
  );
  const aiAnalyticsAvailable = aiEnabledRestaurantIds.size > 0;
  const themeComments: Array<{ rating: number; comment: string }> = themesFeedbacks
    .filter(
      (f) => typeof f.restaurantId === 'string' && aiEnabledRestaurantIds.has(f.restaurantId),
    )
    .filter((f): f is typeof f & { comment: string } =>
      typeof f.comment === 'string' && f.comment.length > 0,
    )
    .map((f) => ({ rating: f.rating, comment: f.comment }));
  // Cache key AI-açık restoran kapsamını içerir — aksi halde kapsam/flag
  // değişince eski (başka restoranlardan üretilmiş) temalar gösterilirdi.
  const themeCacheKey = `dashboard-themes:v58:${user.id}:${[...aiEnabledRestaurantIds].sort().join(',')}:30d`;
  const cachedDashboardThemes = aiAnalyticsAvailable ? await getCachedThemes(themeCacheKey) : null;
  let dashboardThemes;
  if (!aiAnalyticsAvailable) {
    dashboardThemes = { themes: [], synthesis: '', source: 'fallback' as const };
  } else if (cachedDashboardThemes) {
    dashboardThemes = cachedDashboardThemes;
  } else {
    // Background populate (fire-and-forget). Promise reject olursa Sentry
    // helper içinde zaten yakalanır (CLAUDE.md §15.1 fail-safe pattern).
    void extractThemes(themeComments, locale, themeCacheKey, user.id).catch(() => {});
    // Empty fallback bu request için — UI section'ları null sentry geçer.
    dashboardThemes = { themes: [], synthesis: '', source: 'fallback' as const };
  }

  // ---- "Sizi bekleyenler" ----
  // The waiting feedback itself is listed, so the "reply" task is left out;
  // the other tasks (staff requests, a review link that does not open,
  // customers gone quiet) stay.
  const pendingCount = homeStats.unrepliedCount;
  const otherTasks = buildPendingTasks({
    unrepliedFeedbacks: { count: 0, oldestUnrepliedAt: null },
    staffRequests: {
      count: staffRequests.reduce((sum, open) => sum + open.count, 0),
      oldestAt: staffRequests.map((open) => open.oldestAt).sort((a, b) => Number(a) - Number(b))[0] ?? null,
    },
    googlePlatformCheck: {
      failing: homeStats.googleFailingCheckAt !== null,
      lastCheckedAt: homeStats.googleFailingCheckAt,
    },
    churnedCustomers: { count: homeStats.churnedCustomers },
    limit: 3,
    isTr,
  });

  const hasRestaurant = user.restaurants.length > 0;
  const isTeamMember = payload.role === 'team_member';
  const scopedHref = (href: string) => {
    if (!selectedRestaurantId) return href;
    const [path, query = ''] = href.split('?');
    const params = new URLSearchParams(query);
    params.set('restaurantId', selectedRestaurantId);
    const search = params.toString();
    return search ? `${path}?${search}` : path;
  };

  // ---- "Buaze ile" card (lib/since-buaze.ts): since the first rating, plus
  // the Google Business Profile baseline taken at connect (§43). One
  // business at a time; Places data is never stored (§5.1.2).
  const sinceBusinessId = selectedRestaurantId;
  const lastWindowStart = new Date(now - 30 * 86400000);
  const [sinceStatsRows, sinceBaseline, sinceGoogleCache] = sinceBusinessId
    ? await readAll([
        prisma.$queryRaw<
          Array<{
            first_at: Date | null;
            total: number;
            redirects: number;
            first_avg: number | null;
            first_count: number;
            last_avg: number | null;
            last_count: number;
          }>
        >(Prisma.sql`
          WITH f AS (
            SELECT rating, redirected AND platform IS NOT NULL AS opened, created_at FROM feedback
            WHERE restaurant_id = ${sinceBusinessId} AND rating BETWEEN 1 AND 5
          ), s AS (SELECT min(created_at) AS first_at FROM f)
          SELECT s.first_at,
            count(f.*)::int AS total,
            count(f.*) FILTER (WHERE f.opened)::int AS redirects,
            avg(f.rating) FILTER (WHERE f.created_at < s.first_at + interval '30 days')::float AS first_avg,
            count(f.*) FILTER (WHERE f.created_at < s.first_at + interval '30 days')::int AS first_count,
            avg(f.rating) FILTER (WHERE f.created_at >= ${lastWindowStart})::float AS last_avg,
            count(f.*) FILTER (WHERE f.created_at >= ${lastWindowStart})::int AS last_count
          FROM s LEFT JOIN f ON true
          GROUP BY s.first_at
        `),
        prisma.restaurantHealthSnapshot.findFirst({
          where: { restaurantId: sinceBusinessId, kind: 'baseline' },
          orderBy: { capturedAt: 'asc' },
          select: { capturedAt: true, googleRating: true, googleReviewCount: true },
        }),
        prisma.googleReviewCache.findUnique({
          where: { restaurantId: sinceBusinessId },
          select: { averageRating: true, totalReviewCount: true, fetchedAt: true },
        }),
      ])
    : [[], null, null];
  const sinceStats = sinceStatsRows[0] ?? null;
  const sinceBusiness = selectedRestaurant;
  const sinceView = sinceBusinessId
    ? buildSinceBuaze(
        {
          now: new Date(now),
          firstRatingAt: sinceStats?.first_at ?? null,
          google:
            sinceBaseline || sinceBusiness?.initialGoogleRating != null
              ? {
                  baseRating: sinceBaseline?.googleRating ?? sinceBusiness?.initialGoogleRating ?? null,
                  baseCount: sinceBaseline?.googleReviewCount ?? null,
                  baseAt: sinceBaseline?.capturedAt ?? null,
                  currentRating: sinceGoogleCache?.averageRating ?? sinceBusiness?.currentGoogleRating ?? null,
                  currentCount: sinceGoogleCache?.fetchedAt ? sinceGoogleCache.totalReviewCount : null,
                  goal: readRatingGoal(sinceBusiness?.googleRatingGoal),
                }
              : null,
          qr: sinceStats
            ? {
                firstAvg: sinceStats.first_avg,
                firstCount: sinceStats.first_count,
                lastAvg: sinceStats.last_avg,
                lastCount: sinceStats.last_count,
              }
            : null,
          totals: { ratings: sinceStats?.total ?? 0, redirects: sinceStats?.redirects ?? 0 },
        },
        isTr,
        resolveDisplayTimeZone(),
      )
    : null;

  // Who sent each reply (owner, team member or admin): the feed names the
  // person, AI only drafts (§54).
  const replyAuthorIds = [...new Set(recentReplies.map((r) => r.authorUserId))];
  const [replyUsers, replyAdmins] = replyAuthorIds.length
    ? await prisma.$transaction([
        prisma.user.findMany({ where: { id: { in: replyAuthorIds } }, select: { id: true, name: true } }),
        prisma.adminUser.findMany({ where: { id: { in: replyAuthorIds } }, select: { id: true, username: true } }),
      ])
    : [[], []];
  const replyAuthorName = new Map<string, string>();
  for (const u of replyUsers) if (u.name?.trim()) replyAuthorName.set(u.id, u.name.trim().split(/\s+/)[0]);
  for (const a of replyAdmins) replyAuthorName.set(a.id, 'Buaze');

  // ---- "Son hareketler": what customers and the team did ----
  const activityEvents = buildActivityFeed({
    feedbacks: latestFeedbacks,
    replies: recentReplies.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      source: r.source,
      body: r.body,
      authorName: replyAuthorName.get(r.authorUserId) ?? null,
      feedback: r.feedback,
    })),
    aiDrafts: [],
    systemEvents: [],
    limit: RECENT_EVENTS,
    isTr,
  });

  // §46 — sunucu UTC'de çalışır; selamlama saati işletme saat diliminden.
  const hour =
    Number(
      new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        hourCycle: 'h23',
        timeZone: displayTz,
      }).format(nowDate),
    ) % 24;
  const greeting = isTr
    ? hour >= 5 && hour < 12
      ? 'Günaydın'
      : hour >= 12 && hour < 18
        ? 'İyi günler'
        : 'İyi akşamlar'
    : hour >= 5 && hour < 12
      ? 'Good morning'
      : hour >= 12 && hour < 18
        ? 'Good afternoon'
        : 'Good evening';
  const userFirstName = user.name?.trim().split(/\s+/)[0] || '';

  // §40.10 anti-double-skeleton — server-compute activation here so the
  // ActivationChecklistCard hydrates with data and skips its own loading
  // skeleton flash (Next.js segment loading.tsx already covered the wait).
  // Profile fields come from the business list, the feedback total from the
  // per-business groupBy and the QR count from the stats query above; only
  // the activation state row is read here. A failure there stays soft: the
  // client refetches via its own GET /activation endpoint.
  let initialActivation: ReturnType<typeof computeActivation> | undefined;
  if (activationTarget) {
    try {
      const activationRead = await activationStatePromise;
      if (!activationRead || !activationRead.ok) throw activationRead?.error ?? new Error('activation state unavailable');
      const activationState = activationRead.row;
      initialActivation = computeActivation({
        restaurant: {
          name: activationTarget.name,
          category: activationTarget.category,
          googleReviewUrl: activationTarget.googleReviewUrl,
          googleEnabled: activationTarget.googleEnabled,
        },
        state: activationState,
        qrGenerationCount: homeStats.activationQrCount,
        feedbackCount: ratingCounts.find((r) => r.restaurantId === activationTarget.id)?._count._all ?? 0,
      });
    } catch (activationError) {
      // Soft-fail: client will refetch via own GET /activation endpoint.
      console.error('[DashboardPage] activation hydration failed', activationError);
    }
  }

  // ---- What the cards say ----
  const fmtNum = (n: number) => n.toLocaleString(isTr ? 'tr-TR' : 'en-US');
  const fmtRating = (n: number) => (isTr ? n.toFixed(1).replace('.', ',') : n.toFixed(1));
  const scopeText = DASHBOARD_SCOPE_TEXT[scope];
  const prevRatings = prevAggregate._count._all;
  const ratingChange = describeRatingChange(totals.average, prevAggregate._avg.rating ?? null, isTr);
  const customerName = (name: string | null, consent: boolean | null) => {
    const [first, last] = consent === false ? [] : (name ?? '').trim().split(/\s+/);
    return first ? `${first}${last ? ` ${last.charAt(0).toLocaleUpperCase('tr-TR')}.` : ''}` : isTr ? 'İsimsiz müşteri' : 'Unnamed customer';
  };
  const waitingItems: WaitingItem[] = waitingRows.map((f) => {
    const label = normalizeQrLabel(f.tableNumber);
    return {
      id: f.id,
      name: customerName(f.name, f.hasKvkkConsent),
      rating: f.rating,
      quote: oneLineQuote(f.comment),
      place: label ? qrPointLabel(label, isTr ? 'tr' : 'en') : undefined,
      when: formatRelative(f.createdAt, nowDate, isTr),
      href: scopedHref(`/${locale}/dashboard/feedbacks?id=${f.id}`),
    };
  });
  // Nothing rated yet, ever: the business's own QR to try, not empty charts.
  const hasRatings = ratingCounts.some((r) => r._count._all > 0);
  const firstRunBusiness = !hasRatings ? selectedRestaurant : null;
  const analyticsHref = scopedHref(`/${locale}/dashboard/analytics`);
  // The setup card leaves by itself once ratings come in.
  const ratingsEver = ratingCounts.reduce((sum, r) => sum + r._count._all, 0);
  const showsSetup = activationTarget !== null && !(initialActivation?.isComplete && ratingsEver >= QR_IS_OUT_AT);

  // Under the greeting: today, in one line.
  const today = periodRows.filter((r) => isSameDayInTimeZone(r.createdAt, nowDate)).length;
  const todayText = isTr
    ? today > 0
      ? `Bugün ${fmtNum(today)} puan geldi.`
      : 'Bugün henüz puan gelmedi.'
    : today > 0
      ? `${fmtNum(today)} ${today === 1 ? 'rating' : 'ratings'} today.`
      : 'No ratings yet today.';
  const atWorkText = isTr ? `${atWork} kişi şu an çalışıyor` : `${atWork} ${atWork === 1 ? 'person is' : 'people are'} at work now`;
  const todayLine =
    hasRatings || atWork > 0 ? (
      <>
        {hasRatings && todayText}
        {hasRatings && atWork > 0 && ' '}
        {atWork > 0 && (
          <Link
            href={scopedHref(`/${locale}/dashboard/attendance`)}
            className="text-pn-ink underline decoration-pn-line-strong underline-offset-4 hover:decoration-pn-ink"
          >
            {atWorkText}
          </Link>
        )}
      </>
    ) : undefined;

  const waitingCard = (
    <WaitingCard
      items={waitingItems}
      total={pendingCount}
      inboxHref={scopedHref(`/${locale}/dashboard/feedbacks?tab=low&hasReply=pending`)}
      tasks={otherTasks.map((task) => ({ ...task, href: scopedHref(task.href) }))}
      isTr={isTr}
      className="lg:col-start-2 lg:row-start-1"
    />
  );

  return (
    <div className="mx-auto max-w-[1280px] space-y-3 px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4">
      <PageHeader title={userFirstName ? `${greeting}, ${userFirstName}` : greeting} subtitle={todayLine} />

      {!hasRestaurant && (
        <WelcomeCard addHref={isTeamMember ? undefined : `/${locale}/dashboard/restaurants/new`} isTr={isTr} />
      )}
      {firstRunBusiness && (
        <FirstRunCard
          businessName={firstRunBusiness.name}
          qrUrl={defaultQrUrl(firstRunBusiness.slug)}
          printHref={scopedHref(`/${locale}/dashboard/qr?kit=1`)}
          isTr={isTr}
        />
      )}
      {activationTarget && showsSetup && (
        <ActivationChecklistCard
          key={activationTarget.id}
          restaurantId={activationTarget.id}
          locale={locale}
          initialResult={initialActivation}
        />
      )}

      {/* One order for everybody: what waits, the numbers and what happened,
          then the rest. On a wide screen what waits and the rest stand in the
          right column; the source order stays the phone's. */}
      {hasRestaurant && (
        <div
          className={`flex flex-col gap-3 ${
            hasRatings ? 'lg:grid lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start' : ''
          }`}
        >
          {/* Before the first rating only if somebody waits for an answer. */}
          {(hasRatings || otherTasks.length > 0) && waitingCard}

          <div className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            {hasRatings && (
              <RatingOverviewCard
                period={<ScopeDropdown current={scope} isTr={isTr} />}
                average={{
                  key: 'average',
                  label: metricLabel('avgRating', isTr),
                  info: metricInfo('avgRating', isTr),
                  value: totals.average === null ? '—' : fmtRating(totals.average),
                  change: ratingChange,
                  caption: totals.average === null ? (isTr ? 'Bu dönemde puan yok' : 'No ratings in this period') : undefined,
                }}
                stats={[
                  {
                    key: 'ratings',
                    label: metricLabel('ratings', isTr),
                    info: metricInfo('ratings', isTr),
                    value: fmtNum(totals.ratings),
                    change: describeChange(totals.ratings, prevRatings, { isTr }),
                  },
                  {
                    key: 'redirects',
                    label: isTr ? 'Açılan sayfa' : 'Page opened',
                    info: metricInfo('redirects', isTr),
                    series: 'redirects',
                    value: fmtNum(totals.redirects),
                    change: describeChange(totals.redirects, prevRedirects, { isTr }),
                  },
                  {
                    key: 'feedback',
                    label: metricLabel('feedback', isTr),
                    info: metricInfo('feedback', isTr),
                    series: 'feedback',
                    value: fmtNum(totals.feedback),
                    // More private feedback is neither good nor bad news.
                    change: { ...describeChange(totals.feedback, prevFeedback, { isTr }), tone: 'neutral' },
                  },
                ]}
                points={volumePoints}
                comparedTo={isTr ? scopeText.vsTr : scopeText.vsEn}
                openHref={analyticsHref}
                openLabel={isTr ? 'Analitiği aç' : 'Open analytics'}
                isTr={isTr}
              />
            )}
            <ActivityFeed
              key={restIds.join(',')}
              events={activityEvents}
              restaurantIds={restIds}
              isTr={isTr}
              viewAllHref={scopedHref(`/${locale}/dashboard/feedbacks`)}
            />
            {(dashboardThemes.themes.length > 0 || dashboardThemes.synthesis) && (
              <TopicsCard
                summary={dashboardThemes.synthesis}
                topics={dashboardThemes.themes}
                href={analyticsHref}
                isTr={isTr}
              />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-2">
            {sinceView && <SinceBuazeCard view={sinceView} isTr={isTr} />}
            {/* Low-rating notifications on this device (§66); renders nothing
                when they are on, unsupported or dismissed. */}
            <PanelPushPrompt locale={locale === 'en' ? 'en' : 'tr'} />
            {/* Paid modules (§5.2, §15.2). Owners only. */}
            {!isTeamMember && <ModulesHomeCard locale={locale === 'en' ? 'en' : 'tr'} initialData={await modulesOverview} />}
          </div>
        </div>
      )}
    </div>
  );
}
