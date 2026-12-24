/**
 * "Hesabınız ücretsiz pakete geçti" notice (CLAUDE.md §15.2). Call it after
 * moveLapsedOwnerToFree (src/lib/free-tier-server.ts) returned 'moved': the
 * owner's trial or paid card period ended and they now continue on the
 * free plan, with every business they have.
 *
 * Sends at most once per 20 days per owner (LifecycleEmailLog type
 * `free_plan_started`), only to an active restaurant owner who is still on
 * the free plan (a payment settled in between wins). A refused send is tried
 * again once after a short wait; a notice that still failed is sent again by
 * the daily sweep for a few days (retryFailedFreePlanNotices). Never throws.
 */
import { prisma } from '@/lib/prisma';
import { FREE_PLAN } from '@/lib/free-tier';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { sendFreePlanStartedEmail } from '@/lib/email';
import { MAIL_SEND_GAP_MS } from '@/lib/email-internal';
import { notifyOpsOfMailFailure } from '@/lib/email/ops-alert';
import { alreadySent, recordSent, type AlreadySentParams, type RecordSentParams } from '@/lib/email/lifecycle';
import type { FreePlanStartedParams } from '@/lib/email/templates/free-plan-started';

export type FreePlanNoticeReason = 'trial' | 'plan';
export type FreePlanNoticeResult = 'sent' | 'skipped' | 'failed';

/** One notice per owner within this window (a quick re-lapse after a short paid period is not mailed twice). */
export const FREE_PLAN_NOTICE_COOLDOWN_DAYS = 20;
/** Wait before the second attempt of a refused send (Resend 5xx, network). */
export const FREE_PLAN_NOTICE_RETRY_MS = 3000;
/** A failed notice is sent again by the daily sweep for this long after it failed. */
export const FREE_PLAN_NOTICE_CATCH_UP_DAYS = 3;
/** Failed rows younger than this are left alone (their in-call retry may still be running). */
export const FREE_PLAN_NOTICE_CATCH_UP_MIN_AGE_MS = 10 * 60_000;

export interface FreePlanNoticeUser {
  id: string;
  email: string;
  name: string | null;
  locale: string | null;
  isActive: boolean;
  role: string;
  plan: string | null;
  deactivatedAt: Date | null;
  scheduledDeletionAt: Date | null;
}

export interface FreePlanNoticeOptions {
  /** Plan modules that turned off with the move; the mail lists only these (none: no list). */
  offModules?: readonly string[] | null;
  /** A resend of a failed notice (catch-up); marked in the delivery log so it is not resent again. */
  catchUp?: boolean;
}

/** True when the owner should get the notice (before the cooldown check). */
export function freePlanNoticeEligible(user: FreePlanNoticeUser | null): user is FreePlanNoticeUser {
  if (!user) return false;
  if (!user.isActive || user.deactivatedAt || user.scheduledDeletionAt) return false;
  if (user.role !== 'restaurant_owner') return false;
  if (!user.email) return false;
  return user.plan === FREE_PLAN;
}

/** The page where the owner picks the plan and pays. */
export function freePlanPlansUrl(appUrl: string, locale: 'tr' | 'en'): string {
  return `${appUrl.replace(/\/+$/, '')}/${locale}/dashboard/modules`;
}

export interface FreePlanNoticeDeps {
  loadUser: (userId: string) => Promise<FreePlanNoticeUser | null>;
  alreadySent: (params: AlreadySentParams) => Promise<boolean>;
  send: (params: FreePlanStartedParams & { to: string; locale: 'tr' | 'en'; catchUp?: boolean }) => Promise<boolean>;
  recordSent: (params: RecordSentParams) => Promise<void>;
  appUrl: string;
  /** Wait before the second attempt (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>;
  /** Called once when both attempts failed (ops alert). */
  onFailure?: (info: { userId: string; recipient: string; locale: 'tr' | 'en'; reason: FreePlanNoticeReason }) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The notice with injectable dependencies (tests). Never throws. */
export async function runFreePlanStartedNotice(
  userId: string,
  reason: FreePlanNoticeReason,
  deps: FreePlanNoticeDeps,
  opts: FreePlanNoticeOptions = {},
): Promise<FreePlanNoticeResult> {
  try {
    const user = await deps.loadUser(userId);
    if (!freePlanNoticeEligible(user)) return 'skipped';
    if (
      await deps.alreadySent({
        userId: user.id,
        type: 'free_plan_started',
        cooldownDays: FREE_PLAN_NOTICE_COOLDOWN_DAYS,
      })
    ) {
      return 'skipped';
    }
    const locale: 'tr' | 'en' = user.locale === 'en' ? 'en' : 'tr';
    const params: FreePlanStartedParams & { to: string; locale: 'tr' | 'en'; catchUp?: boolean } = {
      to: user.email,
      locale,
      firstName: user.name,
      reason,
      pricingUrl: freePlanPlansUrl(deps.appUrl, locale),
    };
    if (opts.offModules != null) params.offModules = opts.offModules;
    if (opts.catchUp) params.catchUp = true;
    let ok = await deps.send(params);
    if (!ok) {
      // A 5xx or network error is usually gone a few seconds later (lifecycle-email-rules sendWithRetry).
      await (deps.sleep ?? defaultSleep)(FREE_PLAN_NOTICE_RETRY_MS);
      ok = await deps.send(params);
    }
    if (!ok) {
      console.error('[free-plan-notice] send failed', { userId: user.id, reason });
      if (deps.onFailure) await deps.onFailure({ userId: user.id, recipient: user.email, locale, reason }).catch(() => undefined);
      return 'failed';
    }
    await deps.recordSent({ userId: user.id, type: 'free_plan_started', metadata: { reason } });
    return 'sent';
  } catch (err) {
    // No PII: the user id and the error name only.
    console.error('[free-plan-notice] failed', {
      userId,
      errName: err instanceof Error ? err.name : 'unknown',
    });
    return 'failed';
  }
}

export async function sendFreePlanStartedNotice(
  userId: string,
  reason: FreePlanNoticeReason,
  opts: FreePlanNoticeOptions = {},
): Promise<FreePlanNoticeResult> {
  return runFreePlanStartedNotice(
    userId,
    reason,
    {
      loadUser: (id) =>
        prisma.user.findUnique({
          where: { id },
          select: {
            id: true,
            email: true,
            name: true,
            locale: true,
            isActive: true,
            role: true,
            plan: true,
            deactivatedAt: true,
            scheduledDeletionAt: true,
          },
        }),
      alreadySent,
      send: sendFreePlanStartedEmail,
      recordSent,
      appUrl: process.env.NEXT_PUBLIC_APP_URL || 'https://www.buaze.com',
      onFailure: ({ userId: id, recipient, locale, reason: why }) =>
        notifyOpsOfMailFailure({
          template: 'free-plan-started',
          recipient,
          reason: 'send_failed_after_retry',
          userLocale: locale,
          metadata: { userId: id, reason: why },
        }),
    },
    opts,
  );
}

// ─── Catch-up: failed notices are sent again ────────────────────────────

/** A `free-plan-started` delivery log row with status 'failed'. */
export interface FailedNoticeRow {
  recipient: string;
  metadata: unknown;
}

export interface NoticeToRetry {
  email: string;
  reason: FreePlanNoticeReason;
  /** Undefined when the failed send did not record them (the mail then lists the trial defaults). */
  offModules?: string[];
}

/**
 * The notices to send again, one per recipient (newest row first). Resends
 * themselves (`catchUp`) are skipped, so an address that keeps failing is
 * retried only while its first failure is inside the catch-up window.
 */
export function noticesToRetry(rows: readonly FailedNoticeRow[]): NoticeToRetry[] {
  const seen = new Set<string>();
  const out: NoticeToRetry[] = [];
  for (const row of rows) {
    const meta = row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {};
    if (meta.catchUp) continue;
    const email = row.recipient?.trim();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    // `lapse` holds the reason on failed rows (their `reason` is the send error).
    const lapse = meta.lapse ?? meta.reason;
    const item: NoticeToRetry = { email, reason: lapse === 'trial' ? 'trial' : 'plan' };
    if (typeof meta.offModules === 'string') item.offModules = normalizeModuleKeys(meta.offModules.split(','));
    out.push(item);
  }
  return out;
}

export interface FreePlanCatchUpDeps {
  /** Failed rows created in [since, before), newest first. */
  listFailed: (since: Date, before: Date) => Promise<FailedNoticeRow[]>;
  /** The restaurant owner with this e-mail, or null. */
  findOwnerId: (email: string) => Promise<string | null>;
  notify: (userId: string, reason: FreePlanNoticeReason, opts: FreePlanNoticeOptions) => Promise<FreePlanNoticeResult>;
  sleep: (ms: number) => Promise<void>;
}

/**
 * Sends failed notices again. It cannot double-send: the notice itself skips
 * owners who got it within 20 days (the log is written only after Resend
 * accepted it) and owners who are no longer on the free plan.
 */
export async function runFreePlanNoticeCatchUp(
  now: Date,
  deps: FreePlanCatchUpDeps,
): Promise<{ retried: number; sent: number }> {
  const since = new Date(now.getTime() - FREE_PLAN_NOTICE_CATCH_UP_DAYS * 24 * 60 * 60_000);
  const before = new Date(now.getTime() - FREE_PLAN_NOTICE_CATCH_UP_MIN_AGE_MS);
  const todo = noticesToRetry(await deps.listFailed(since, before));
  let retried = 0;
  let sent = 0;
  for (const n of todo) {
    const userId = await deps.findOwnerId(n.email);
    if (!userId) continue;
    const result = await deps.notify(userId, n.reason, { offModules: n.offModules, catchUp: true });
    if (result === 'skipped') continue;
    retried += 1;
    if (result === 'sent') sent += 1;
    await deps.sleep(MAIL_SEND_GAP_MS);
  }
  return { retried, sent };
}

/** Daily sweep step (moveLapsedOwnersToFree): resends notices that failed in the last few days. */
export async function retryFailedFreePlanNotices(now: Date = new Date()): Promise<{ retried: number; sent: number }> {
  return runFreePlanNoticeCatchUp(now, {
    listFailed: async (since, before) => {
      const failed = await prisma.mailDeliveryLog.findMany({
        where: { template: 'free-plan-started', status: 'failed', createdAt: { gte: since, lt: before } },
        select: { recipient: true, metadata: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      if (failed.length === 0) return failed;
      // A later accepted send (an in-call retry whose log write failed) already reached the owner.
      const sent = await prisma.mailDeliveryLog.findMany({
        where: {
          template: 'free-plan-started',
          status: 'sent',
          recipient: { in: [...new Set(failed.map((r) => r.recipient))] },
          createdAt: { gte: since },
        },
        select: { recipient: true, createdAt: true },
      });
      return failed.filter(
        (row) => !sent.some((s) => s.recipient === row.recipient && s.createdAt.getTime() > row.createdAt.getTime()),
      );
    },
    findOwnerId: async (email) => {
      const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
      return user && user.role === 'restaurant_owner' ? user.id : null;
    },
    notify: sendFreePlanStartedNotice,
    sleep: defaultSleep,
  });
}
