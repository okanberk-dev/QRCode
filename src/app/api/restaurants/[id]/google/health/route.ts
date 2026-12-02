import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getPanelActorFromRequest } from '@/lib/auth';
import { canAccessRestaurant, resolveOwnerUserId } from '@/lib/panel-access';
import { ApiErrors } from '@/lib/api-errors';
import { validateBody } from '@/lib/api/validate';
import { prisma } from '@/lib/prisma';
import { readAll } from '@/lib/db-batch';
import { rateLimit } from '@/lib/rate-limit';
import { AI_QUOTAS, checkLayeredAiQuota } from '@/lib/ai-quota';
import { chatCompletion, hasOpenAIKey } from '@/lib/openai';
import { HAS_EMAIL, LOW_RATING_MAX } from '@/lib/feedback-metrics';
import { latestChecksByProvider, providerColumnsSelect } from '@/lib/platform-link-test';
import { summarizeReviewPlatformLinks, type LatestCheckLite } from '@/lib/platform-link-status';
import {
  HEALTH_BUSINESS_STATUSES,
  buildHealthAiMessages,
  buildRulesAnalysis,
  computeGoogleHealth,
  parseHealthAiAnswer,
  type GoogleReviewFacts,
  type HealthAnalysis,
  type HealthFacts,
  type HealthLocale,
  type QrFeedbackFacts,
} from '@/lib/google-health';
import { withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST /api/restaurants/[id]/google/health — "Google işletme sağlığı".
 *
 * Body (Zod `.strict()`):
 *   - `places`: the live Places profile reduced in the browser to numbers,
 *     booleans and an enum (or null when it could not be read). Used for this
 *     response only; nothing derived from Places is stored (CLAUDE.md §5.1.2).
 *   - `ai: true`: also run "AI ile analiz et" (button only, never on page
 *     open — §15). Gated by the business's `aiAnalyticsEnabled` module;
 *     without it the response says `aiLocked: true` (200, not an error).
 *
 * The rest is read here: Business Profile review aggregates (`google_reviews`,
 * when the reply feature is on for the business), Buaze QR ratings of the last
 * 90 days (§58 rules) and failing review platform links. Only those numbers
 * reach the model; review text never does, and the AI answer is not saved.
 * Any AI problem (no key, quota, rate limit, bad answer) returns the
 * rule-based analysis with `source: 'rules'`.
 */

const PlacesSchema = z
  .object({
    rating: z.number().min(0).max(5).nullable(),
    ratingCount: z.number().int().min(0).max(10_000_000).nullable(),
    hasPhone: z.boolean(),
    hasWebsite: z.boolean(),
    hasOpeningHours: z.boolean(),
    photoCount: z.number().int().min(0).max(10),
    businessStatus: z.enum(HEALTH_BUSINESS_STATUSES),
    hasCategory: z.boolean(),
  })
  .strict();

const BodySchema = z
  .object({
    ai: z.boolean().optional(),
    places: PlacesSchema.nullable().optional(),
  })
  .strict();

type Body = z.infer<typeof BodySchema>;

const DAY_MS = 24 * 60 * 60 * 1000;
const QR_WINDOW_DAYS = 90;
/** Plain (non-AI) reads per business per minute — a guard against loops, not a product limit. */
const READS_PER_MINUTE = 60;
/** "AI ile analiz et" per business: 6 per 10 minutes. */
const AI_PER_WINDOW = 6;
const AI_WINDOW_MS = 10 * 60 * 1000;

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

async function loadGoogleFacts(restaurantId: string, now: Date): Promise<GoogleReviewFacts | null> {
  const since30 = new Date(now.getTime() - 30 * DAY_MS);
  const since60 = new Date(now.getTime() - 60 * DAY_MS);
  const [byRating, total, unanswered, last30, prev30] = await readAll([
    prisma.googleReview.groupBy({
      by: ['rating'],
      where: { restaurantId },
      _count: { _all: true },
    }),
    prisma.googleReview.count({ where: { restaurantId } }),
    prisma.googleReview.count({ where: { restaurantId, hasReply: false } }),
    prisma.googleReview.aggregate({
      where: { restaurantId, createTime: { gte: since30 } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
    prisma.googleReview.aggregate({
      where: { restaurantId, createTime: { gte: since60, lt: since30 } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
  ]);
  if (total === 0) return null;

  const distribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  let starSum = 0;
  let starCount = 0;
  for (const row of byRating) {
    const stars = row.rating;
    const count = row._count._all;
    if (typeof stars !== 'number' || stars < 1 || stars > 5) continue;
    distribution[stars - 1] += count;
    starSum += stars * count;
    starCount += count;
  }
  return {
    total,
    average: starCount > 0 ? starSum / starCount : null,
    distribution,
    unanswered,
    last30: last30._count._all,
    prev30: prev30._count._all,
    last30Average: finiteOrNull(last30._avg.rating),
    prev30Average: finiteOrNull(prev30._avg.rating),
  };
}

async function loadQrFacts(restaurantId: string, now: Date): Promise<QrFeedbackFacts> {
  const since = new Date(now.getTime() - QR_WINDOW_DAYS * DAY_MS);
  // §58: every QR rating (redirects included) counts for the average; a
  // reply is possible only for 1–3★ private feedback with an e-mail.
  const answerableWhere: Prisma.FeedbackWhereInput = {
    restaurantId,
    createdAt: { gte: since },
    redirected: false,
    rating: { lte: LOW_RATING_MAX },
    ...HAS_EMAIL,
  };
  const [all, lowRated, answerable, answered] = await readAll([
    prisma.feedback.aggregate({
      where: { restaurantId, createdAt: { gte: since } },
      _count: { _all: true },
      _avg: { rating: true },
    }),
    prisma.feedback.count({
      where: { restaurantId, createdAt: { gte: since }, rating: { lte: LOW_RATING_MAX } },
    }),
    prisma.feedback.count({ where: answerableWhere }),
    prisma.feedback.count({ where: { ...answerableWhere, replies: { some: {} } } }),
  ]);
  return {
    ratings: all._count._all,
    average: finiteOrNull(all._avg.rating),
    lowRated,
    answerable,
    answered,
  };
}

async function handlePOST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return ApiErrors.unauthorized();
  const { id } = await params;
  if (!(await canAccessRestaurant(actor, id))) return ApiErrors.forbidden();

  const raw = await req.json().catch(() => null);
  const parsed = validateBody<Body>(BodySchema, raw ?? {});
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const reads = await rateLimit(`google-health:read:${id}`, READS_PER_MINUTE, 60_000);
  if (!reads.allowed) {
    return ApiErrors.tooManyRequests(
      'Çok fazla istek gönderildi. Biraz sonra tekrar deneyin.',
      'TOO_MANY_REQUESTS',
      reads.retryAfterSeconds,
    );
  }

  const locale: HealthLocale = new URL(req.url).searchParams.get('locale') === 'en' ? 'en' : 'tr';
  const now = new Date();

  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    select: {
      id: true,
      category: true,
      aiAnalyticsEnabled: true,
      googleReviewManagementEnabled: true,
      externalPlatformsEnabled: true,
      defaultRedirectPlatform: true,
      ...providerColumnsSelect(),
    },
  });
  if (!restaurant) return ApiErrors.notFound();

  // One group after the other: each runs its own reads side by side, so at
  // most five queries share the pool at a time (CLAUDE.md §14.1).
  // The reply feature's own data (§54) is read only while it is on.
  const google = restaurant.googleReviewManagementEnabled ? await loadGoogleFacts(id, now) : null;
  const qr = await loadQrFacts(id, now);
  const checkRows = await latestChecksByProvider(id);

  const checks: Record<string, LatestCheckLite> = {};
  for (const row of checkRows) {
    checks[row.provider] = {
      ok: row.ok,
      checkedAt: new Date(row.checkedAt).toISOString(),
      error: row.error,
      statusCode: row.statusCode,
    };
  }
  const failingLinks = summarizeReviewPlatformLinks(restaurant, checks).issue;

  const facts: HealthFacts = {
    places: body.places ?? null,
    google,
    qr,
    failingLinks,
  };
  const result = computeGoogleHealth(facts, { locale, restaurantId: id });
  const aiLocked = !restaurant.aiAnalyticsEnabled;

  let ai: HealthAnalysis | null = null;
  let aiNotice: 'rate_limited' | 'unavailable' | null = null;
  if (body.ai && !aiLocked) {
    const rules = buildRulesAnalysis(facts, result, locale);
    ai = rules;
    const burst = await rateLimit(`google-health:ai:${id}`, AI_PER_WINDOW, AI_WINDOW_MS);
    if (!burst.allowed) {
      aiNotice = 'rate_limited';
    } else if (!hasOpenAIKey()) {
      aiNotice = 'unavailable';
    } else {
      const ownerId = (await resolveOwnerUserId(actor)) ?? actor.id;
      const quota = await checkLayeredAiQuota([
        { scope: 'google-health:ws', identifier: ownerId, dailyLimit: AI_QUOTAS.GOOGLE_HEALTH_WORKSPACE_DAY },
        { scope: 'google-health:global', identifier: 'global', dailyLimit: AI_QUOTAS.GOOGLE_HEALTH_GLOBAL_DAY },
      ]);
      if (!quota.allowed) {
        aiNotice = 'unavailable';
      } else {
        const answer = await chatCompletion(buildHealthAiMessages(facts, result, locale), {
          temperature: 0.3,
          maxTokens: 700,
          timeoutMs: 20_000,
        });
        const analysis = parseHealthAiAnswer(answer, rules.actions);
        if (analysis) ai = analysis;
        else aiNotice = 'unavailable';
      }
    }
  }

  return NextResponse.json(
    {
      score: result.score,
      label: result.label,
      breakdown: result.breakdown,
      recommendations: result.recommendations,
      ai,
      aiLocked,
      aiNotice,
      // Which inputs fed the score (the card explains what is missing).
      inputs: {
        places: facts.places !== null,
        googleReviews: google !== null,
        qrRatings: qr.ratings,
      },
      checkedAt: now.toISOString(),
    },
    { headers: NO_STORE },
  );
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const POST = withServerTiming(handlePOST);
