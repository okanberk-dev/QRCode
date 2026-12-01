/**
 * "Hesabınız ücretsiz pakete geçti" notice (CLAUDE.md §15.2). Call it after
 * moveLapsedOwnerToFree (src/lib/free-tier-server.ts) returned 'moved': the
 * owner's trial or paid card period ended and, with at most one business,
 * they now continue on the free plan.
 *
 * Sends at most once per 20 days per owner (LifecycleEmailLog type
 * `free_plan_started`), only to an active restaurant owner who is still on
 * the free plan (a payment settled in between wins). Never throws.
 */
import { prisma } from '@/lib/prisma';
import { FREE_PLAN } from '@/lib/free-tier';
import { sendFreePlanStartedEmail } from '@/lib/email';
import { alreadySent, recordSent, type AlreadySentParams, type RecordSentParams } from '@/lib/email/lifecycle';
import type { FreePlanStartedParams } from '@/lib/email/templates/free-plan-started';

export type FreePlanNoticeReason = 'trial' | 'plan';
export type FreePlanNoticeResult = 'sent' | 'skipped' | 'failed';

/** One notice per owner within this window (a quick re-lapse after a short paid period is not mailed twice). */
export const FREE_PLAN_NOTICE_COOLDOWN_DAYS = 20;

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

/** True when the owner should get the notice (before the cooldown check). */
export function freePlanNoticeEligible(user: FreePlanNoticeUser | null): user is FreePlanNoticeUser {
  if (!user) return false;
  if (!user.isActive || user.deactivatedAt || user.scheduledDeletionAt) return false;
  if (user.role !== 'restaurant_owner') return false;
  if (!user.email) return false;
  return user.plan === FREE_PLAN;
}

/** `${appUrl}/${locale}/pricing`. */
export function freePlanPricingUrl(appUrl: string, locale: 'tr' | 'en'): string {
  return `${appUrl.replace(/\/+$/, '')}/${locale}/pricing`;
}

export interface FreePlanNoticeDeps {
  loadUser: (userId: string) => Promise<FreePlanNoticeUser | null>;
  alreadySent: (params: AlreadySentParams) => Promise<boolean>;
  send: (params: FreePlanStartedParams & { to: string; locale: 'tr' | 'en' }) => Promise<boolean>;
  recordSent: (params: RecordSentParams) => Promise<void>;
  appUrl: string;
}

/** The notice with injectable dependencies (tests). Never throws. */
export async function runFreePlanStartedNotice(
  userId: string,
  reason: FreePlanNoticeReason,
  deps: FreePlanNoticeDeps,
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
    const ok = await deps.send({
      to: user.email,
      locale,
      firstName: user.name,
      reason,
      pricingUrl: freePlanPricingUrl(deps.appUrl, locale),
    });
    if (!ok) {
      console.error('[free-plan-notice] send failed', { userId: user.id, reason });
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
): Promise<FreePlanNoticeResult> {
  return runFreePlanStartedNotice(userId, reason, {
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
  });
}
