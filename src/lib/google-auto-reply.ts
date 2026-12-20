/**
 * Google auto-reply — database side (CLAUDE.md §54 "Otomatik yanıt"). Rules
 * are in google-auto-reply-rules.ts (pure, tested).
 *
 * After a sync stores new reviews, `processGoogleAutoReplies` claims the
 * reviews written since auto-reply was turned on (one UPDATE … RETURNING,
 * so a review is handled once), writes a reply for each in the business's
 * reply settings and either:
 *  - queues it on the existing reply queue as an `auto` job (quota-aware,
 *    retried, idempotent; a manual reply in the meantime wins), or
 *  - keeps it as a draft for the owner (1–3★ with scope 'positive', AI not
 *    available, banned phrase or risk gate).
 * Every reply is also saved as the review's draft, so a failed send leaves
 * something the owner can send with one tap.
 */
import { prisma } from '@/lib/prisma';
import { AI_QUOTAS, checkLayeredAiQuota } from '@/lib/ai-quota';
import { moderateReplyContents } from '@/lib/content-safety';
import { loadReplyAllowedHosts } from '@/lib/reply-allowed-hosts';
import { googleConnectionState, isGoogleTenantAllowed } from '@/lib/gbp-access';
import { parseGoogleLocationsCache, selectedGoogleLocation } from '@/lib/google-business';
import { getReplyAvailability } from '@/lib/google-business-availability';
import { findBannedPhrases, readGoogleReplySettings } from '@/lib/google-reply-settings';
import { draftCommentHash, draftOpening, generateGoogleReviewDraft } from '@/lib/google-review-draft';
import {
  AUTO_REPLY_BATCH,
  AUTO_REPLY_STUCK_MS,
  planAutoReply,
  readAutoReplyConfig,
  type AutoReplyStatus,
} from '@/lib/google-auto-reply-rules';

export interface AutoReplySummary {
  claimed: number;
  queued: number;
  drafted: number;
  blocked: number;
  failed: number;
  jobId: string | null;
  /** Why nothing was claimed (off, paused business, no connection…). */
  idle?: string;
}

interface ClaimedRow {
  id: string;
  reviewId: string;
  reviewName: string;
  reviewerName: string | null;
  rating: number | null;
  originalText: string | null;
  language: string | null;
  comment: string | null;
}

const AUTO_REPLY_SELECT = {
  name: true,
  category: true,
  isActive: true,
  pulseAiEnabled: true,
  googleAiEnabled: true,
  googleReviewManagementEnabled: true,
  googleReplySettings: true,
  googleAutoReplySince: true,
  googleAutoReplyScope: true,
  googleAutoReplyBy: true,
  googleAutoReplyConfirmedAt: true,
  userId: true,
  user: { select: { locale: true, scheduledDeletionAt: true } },
} as const;

function emptySummary(idle?: string): AutoReplySummary {
  return { claimed: 0, queued: 0, drafted: 0, blocked: 0, failed: 0, jobId: null, ...(idle ? { idle } : {}) };
}

async function setStatus(ids: string[], status: AutoReplyStatus, code: string | null, now: Date) {
  if (ids.length === 0) return;
  await prisma.googleReview.updateMany({
    where: { id: { in: ids } },
    data: { autoReplyStatus: status, autoReplyCode: code, autoReplyAt: now },
  });
}

/**
 * Handles this business's new reviews. Safe to call from several places at
 * once (claim is atomic). Runs the created job for up to `budgetMs`; the
 * refresh cron resumes whatever is left.
 */
export async function processGoogleAutoReplies(
  restaurantId: string,
  opts: { now?: Date; budgetMs?: number } = {},
): Promise<AutoReplySummary> {
  const now = opts.now ?? new Date();
  const restaurant = await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: AUTO_REPLY_SELECT });
  if (!restaurant) return emptySummary('missing');
  const config = readAutoReplyConfig(restaurant);
  if (!config.enabled || !config.since) return emptySummary('off');
  if (!restaurant.isActive || !restaurant.googleReviewManagementEnabled || !restaurant.userId) {
    return emptySummary('business_inactive');
  }
  if (restaurant.user?.scheduledDeletionAt) return emptySummary('account_deleting');
  // Nothing is claimed while replies cannot go out: the reviews stay
  // unhandled and are picked up once the reason is gone.
  if ((await getReplyAvailability(now)) !== 'available') return emptySummary('reply_unavailable');
  if (!(await isGoogleTenantAllowed(restaurant.userId))) return emptySummary('tenant_not_allowed');
  const integration = await prisma.googleIntegration.findUnique({
    where: { userId: restaurant.userId },
    select: { locationsJson: true, refreshToken: true, clientId: true, invalidReason: true },
  });
  if (!integration || googleConnectionState(integration, process.env.GOOGLE_CLIENT_ID) !== 'connected') {
    return emptySummary('not_connected');
  }
  if (!selectedGoogleLocation(parseGoogleLocationsCache(integration.locationsJson), restaurantId)) {
    return emptySummary('no_location');
  }

  // A crashed run leaves rows in `processing`: release them.
  await prisma.googleReview.updateMany({
    where: {
      restaurantId,
      autoReplyStatus: 'processing',
      autoReplyAt: { lt: new Date(now.getTime() - AUTO_REPLY_STUCK_MS) },
    },
    data: { autoReplyStatus: null, autoReplyAt: null },
  });

  const claimed = await prisma.$queryRaw<ClaimedRow[]>`
    UPDATE "google_reviews"
    SET "auto_reply_status" = 'processing', "auto_reply_at" = ${now}, "auto_reply_code" = NULL
    WHERE "id" IN (
      SELECT "id" FROM "google_reviews"
      WHERE "restaurant_id" = ${restaurantId}
        AND "auto_reply_status" IS NULL
        AND "has_reply" = false
        AND "create_time" >= ${config.since}
      ORDER BY "create_time" ASC
      LIMIT ${AUTO_REPLY_BATCH}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING "id", "review_id" AS "reviewId", "review_name" AS "reviewName",
              "reviewer_name" AS "reviewerName", "rating", "original_text" AS "originalText",
              "language", "comment"
  `;
  const summary = emptySummary();
  summary.claimed = claimed.length;
  if (claimed.length === 0) return summary;

  const settings = readGoogleReplySettings(restaurant.googleReplySettings);
  const business = {
    name: restaurant.name,
    category: restaurant.category,
    locale: restaurant.user?.locale === 'en' ? ('en' as const) : ('tr' as const),
    settings,
  };
  const aiOn = restaurant.pulseAiEnabled && restaurant.googleAiEnabled;
  const used = new Set<string>();
  const openings: string[] = [];

  const drafted: { id: string; code: string }[] = [];
  const blocked: { id: string; code: string }[] = [];
  const failed: string[] = [];
  const toCheck: { row: ClaimedRow; body: string }[] = [];

  for (const row of claimed) {
    try {
      const hasText = Boolean(row.originalText?.trim());
      const lowOrText = hasText || (row.rating ?? 0) <= 3;
      let useAi = false;
      if (aiOn && lowOrText) {
        const quota = await checkLayeredAiQuota([
          { scope: 'suggest-reply:ws', identifier: restaurant.userId, dailyLimit: AI_QUOTAS.SUGGEST_REPLY_WORKSPACE_DAY },
          { scope: 'suggest-reply:global', identifier: 'global', dailyLimit: AI_QUOTAS.SUGGEST_REPLY_GLOBAL_DAY },
        ]);
        useAi = quota.allowed;
      }
      const draft = await generateGoogleReviewDraft(row, business, { useAi, used, avoidOpenings: openings });
      used.add(draft.body);
      openings.push(draftOpening(draft.body));

      const source = draft.source === 'ai' ? 'ai_copilot' : 'template_fallback';
      await prisma.googleReviewAiDraft.upsert({
        where: { restaurantId_reviewName: { restaurantId, reviewName: row.reviewName } },
        create: {
          restaurantId,
          reviewName: row.reviewName,
          rating: row.rating ?? 5,
          commentHash: draftCommentHash(row.comment),
          body: draft.body,
          tone: settings.tone,
          source,
        },
        update: {
          body: draft.body,
          source,
          rating: row.rating ?? 5,
          commentHash: draftCommentHash(row.comment),
          generatedAt: now,
        },
      });

      const plan = planAutoReply({ rating: row.rating, hasText, draftSource: draft.source, scope: config.scope });
      if (plan.action === 'draft') {
        drafted.push({ id: row.id, code: plan.code });
        continue;
      }
      if (findBannedPhrases(draft.body, settings.bannedPhrases).length > 0) {
        blocked.push({ id: row.id, code: 'BANNED_PHRASE' });
        continue;
      }
      toCheck.push({ row, body: draft.body });
    } catch (err) {
      console.error('[google auto-reply] draft failed', {
        restaurantId,
        error: err instanceof Error ? err.name : 'unknown',
      });
      failed.push(row.id);
    }
  }

  // Same checks as a manual send (word lists + AI moderation, links limited
  // to the business's own hosts). A blocked reply stays a draft.
  const toQueue: { row: ClaimedRow; body: string }[] = [];
  if (toCheck.length > 0) {
    const allowedHosts = await loadReplyAllowedHosts(restaurantId);
    const safety = await moderateReplyContents(toCheck.map((t) => t.body), { allowedHosts });
    safety.forEach((result, k) => {
      if (result.blocked) blocked.push({ id: toCheck[k].row.id, code: 'CONTENT_BLOCKED' });
      else toQueue.push(toCheck[k]);
    });
  }

  for (const code of new Set(drafted.map((d) => d.code))) {
    await setStatus(drafted.filter((d) => d.code === code).map((d) => d.id), 'drafted', code, now);
  }
  for (const code of new Set(blocked.map((d) => d.code))) {
    await setStatus(blocked.filter((d) => d.code === code).map((d) => d.id), 'blocked', code, now);
  }
  await setStatus(failed, 'failed', 'INTERNAL_ERROR', now);
  summary.drafted = drafted.length;
  summary.blocked = blocked.length;
  summary.failed = failed.length;

  if (toQueue.length > 0) {
    const job = await prisma.googleReplyJob.create({
      data: {
        restaurantId,
        kind: 'auto',
        actorId: config.approvedBy ?? restaurant.userId,
        actorSource: 'user',
        total: toQueue.length,
        confirmedAt: config.approvedAt ?? config.since,
        items: { create: toQueue.map((t) => ({ reviewId: t.row.reviewId, comment: t.body })) },
      },
      select: { id: true },
    });
    await setStatus(toQueue.map((t) => t.row.id), 'queued', null, now);
    summary.queued = toQueue.length;
    summary.jobId = job.id;
    const { processReplyJob } = await import('@/lib/google-reply-jobs');
    await processReplyJob(job.id, { budgetMs: opts.budgetMs ?? 45_000 }).catch((err) => {
      console.error('[google auto-reply] send run failed', { jobId: job.id, message: (err as Error)?.message });
    });
  }
  return summary;
}

/** Safety net (hourly cron): every business with auto-reply on. Reads the DB only. */
export async function processPendingAutoReplies(
  opts: { maxBusinesses?: number; budgetMs?: number } = {},
): Promise<{ businesses: number; queued: number; drafted: number }> {
  const rows = await prisma.restaurant.findMany({
    where: { googleAutoReplySince: { not: null }, isActive: true },
    select: { id: true },
    take: opts.maxBusinesses ?? 100,
  });
  const total = { businesses: rows.length, queued: 0, drafted: 0 };
  for (const { id } of rows) {
    try {
      const r = await processGoogleAutoReplies(id, { budgetMs: opts.budgetMs ?? 20_000 });
      total.queued += r.queued;
      total.drafted += r.drafted;
    } catch (err) {
      console.error('[google auto-reply] business skipped', {
        restaurantId: id,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return total;
}

/**
 * Turning auto-reply off: replies still waiting in the queue are not sent
 * (their drafts stay for the owner).
 */
export async function cancelPendingAutoReplies(restaurantId: string, now: Date = new Date()): Promise<number> {
  const pending = await prisma.googleReplyJobItem.findMany({
    where: { status: 'pending', job: { restaurantId, kind: 'auto' } },
    select: { id: true, reviewId: true },
  });
  if (pending.length === 0) return 0;
  await prisma.googleReplyJobItem.updateMany({
    where: { id: { in: pending.map((p) => p.id) }, status: 'pending' },
    data: { status: 'skipped', errorCode: 'AUTO_REPLY_OFF', nextAttemptAt: null },
  });
  await prisma.googleReview.updateMany({
    where: { restaurantId, reviewId: { in: pending.map((p) => p.reviewId) }, autoReplyStatus: 'queued' },
    data: { autoReplyStatus: 'skipped', autoReplyCode: 'AUTO_REPLY_OFF', autoReplyAt: now },
  });
  return pending.length;
}
