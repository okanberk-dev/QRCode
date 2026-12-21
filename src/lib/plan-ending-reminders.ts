/**
 * "Paket süreniz doluyor" runner (CLAUDE.md §44, §21.34 pattern). Card
 * payments open one month or one year and never charge automatically, so an
 * owner whose paid PayNKolay period ends soon gets a reminder about a week
 * before (`plan_ending_7d`) and in the last two days (`plan_ending_1d`), at
 * most once each per period. Idempotent through LifecycleEmailLog rows whose
 * `metadata.periodEnd` is the period end (BillingSubscription.renewsAt).
 *
 * Called from the daily lifecycle cron (`/api/cron/lifecycle-emails`); this
 * module is not a route. When saved-card reminder mode is on (the billing
 * binding holds and PAYNKOLAY_CARD_STORAGE is on), the renewal engine sends
 * its own reminder (billing-renewal-upcoming) and this runner sends nothing.
 *
 * Never throws: per-row failures are counted, a failed query is logged and
 * returns the counts so far.
 */
import * as Sentry from '@sentry/nextjs';
import { prisma } from '@/lib/prisma';
import { MODULE_SWITCH_SELECT } from '@/lib/plan-modules-catalog';
import { modulesClosingOn, modulesPinnedOn } from '@/lib/module-overrides';
import { isFreeBasePlanRow } from '@/lib/plan-catalog';
import { loadBillingFlags } from '@/lib/billing/flags';
import { MAIL_SEND_GAP_MS } from '@/lib/email-internal';
import { sendPlanEndingReminderEmail } from '@/lib/email';
import { recordSent } from '@/lib/email/lifecycle';
import { notifyOpsOfMailFailure } from '@/lib/email/ops-alert';
import {
  PLAN_ENDING_WINDOW_DAYS,
  daysLeftUntil,
  planEndingLogType,
  planEndingReminderDue,
  planEndingRenewUrl,
  reminderAlreadySent,
} from '@/lib/plan-ending-rules';

export interface PlanEndingReminderSummary {
  /** Subscriptions whose paid period ends within the reminder window. */
  checked: number;
  sent7d: number;
  sent1d: number;
  skipped: number;
  failed: number;
  /** Set when nothing was sent on purpose: the renewal engine owns the reminders. */
  skippedReason?: 'renewal_engine';
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** Subscriptions per run; the window is a week, so a daily run never falls behind. */
const MAX_PER_RUN = 500;
/** Logs older than this cannot belong to a period that ends within the window. */
const LOG_LOOKBACK_DAYS = PLAN_ENDING_WINDOW_DAYS + 7;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function runPlanEndingReminders(now: Date = new Date()): Promise<PlanEndingReminderSummary> {
  const summary: PlanEndingReminderSummary = { checked: 0, sent7d: 0, sent1d: 0, skipped: 0, failed: 0 };

  try {
    // Saved-card reminder mode: the renewal engine schedules a reminder row
    // for every PayNKolay subscription and mails billing-renewal-upcoming
    // (§44.4). Sending this mail too would double the reminders.
    const flags = await loadBillingFlags();
    if (flags.binding.ok && flags.cardStorageIntent) {
      return { ...summary, skippedReason: 'renewal_engine' };
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.buaze.com';
    const windowEnd = new Date(now.getTime() + PLAN_ENDING_WINDOW_DAYS * DAY_MS);

    const subscriptions = await prisma.billingSubscription.findMany({
      where: {
        source: 'paynkolay',
        status: 'active',
        // An owner who chose to stop at the period end is not nudged to extend.
        cancelAtPeriodEnd: false,
        // Auto-renewed subscriptions belong to the renewal engine.
        autoRenew: false,
        renewsAt: { gt: now, lte: windowEnd },
        subscriptionPlanId: { not: null },
      },
      orderBy: { renewsAt: 'asc' },
      take: MAX_PER_RUN,
      select: {
        userId: true,
        renewsAt: true,
        billingCycle: true,
        extraBusinesses: true,
        addonModules: true,
        subscriptionPlan: {
          select: {
            id: true,
            nameTr: true,
            nameEn: true,
            isActive: true,
            paymentProvider: true,
            priceTry: true,
            priceUsd: true,
            contactSales: true,
            modulesManaged: true,
          },
        },
      },
    });
    summary.checked = subscriptions.length;
    if (subscriptions.length === 0) return summary;

    const userIds = subscriptions.map((s) => s.userId);
    const users = await prisma.user.findMany({
      where: {
        id: { in: userIds },
        isActive: true,
        role: 'restaurant_owner',
        // An account scheduled for deletion gets no lifecycle mail (§38.197).
        scheduledDeletionAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        locale: true,
        _count: { select: { restaurants: true } },
        // What turns off if the period lapses (the free plan; pinned switches stay).
        restaurants: { select: { isActive: true, moduleOverrides: true, ...MODULE_SWITCH_SELECT } },
      },
    });
    const userById = new Map(users.map((u) => [u.id, u]));

    // A renewal row for the same period means the renewal engine already
    // handles it (it was scheduled while reminder mode was on).
    const renewals = await prisma.billingRenewal.findMany({
      where: { userId: { in: userIds }, periodEnd: { gt: now, lte: windowEnd } },
      select: { userId: true, periodEnd: true },
    });
    const engineOwned = new Set(renewals.map((r) => `${r.userId}|${r.periodEnd.toISOString()}`));

    const logs = await prisma.lifecycleEmailLog.findMany({
      where: {
        userId: { in: userIds },
        type: { in: ['plan_ending_7d', 'plan_ending_1d'] },
        sentAt: { gte: new Date(now.getTime() - LOG_LOOKBACK_DAYS * DAY_MS) },
      },
      select: { userId: true, type: true, metadata: true },
    });
    const logsByUser = new Map<string, { type: string; metadata: unknown }[]>();
    for (const log of logs) {
      if (!log.userId) continue;
      const list = logsByUser.get(log.userId) ?? [];
      list.push({ type: log.type, metadata: log.metadata });
      logsByUser.set(log.userId, list);
    }

    let sentBefore = false;
    for (const sub of subscriptions) {
      try {
        const user = userById.get(sub.userId);
        const plan = sub.subscriptionPlan;
        const renewsAt = sub.renewsAt;
        const variant = renewsAt ? planEndingReminderDue(renewsAt, now) : null;
        if (!user || !plan || !renewsAt || !variant || engineOwned.has(`${sub.userId}|${renewsAt.toISOString()}`)) {
          summary.skipped++;
          continue;
        }
        const type = planEndingLogType(variant);
        if (reminderAlreadySent(logsByUser.get(sub.userId) ?? [], type, renewsAt)) {
          summary.skipped++;
          continue;
        }

        const locale: 'tr' | 'en' = user.locale === 'en' ? 'en' : 'tr';
        const cycle: 'monthly' | 'yearly' = sub.billingCycle === 'yearly' ? 'yearly' : 'monthly';
        const renewUrl = planEndingRenewUrl({
          appUrl,
          locale,
          planId: plan.id,
          cycle,
          extraBusinesses: sub.extraBusinesses,
          addonModules: sub.addonModules,
          // Status is active here, so a plan taken off sale stays payable for
          // this subscriber (planCheckoutAllowed). On Genel only the extra
          // businesses and add-on modules are paid; nothing kept = nothing to renew.
          purchasable:
            plan.paymentProvider === 'paynkolay' &&
            (plan.priceTry > 0 ||
              (isFreeBasePlanRow(plan) && (sub.extraBusinesses > 0 || sub.addonModules.length > 0))),
        });

        if (sentBefore) await sleep(MAIL_SEND_GAP_MS);
        sentBefore = true;
        const ok = await sendPlanEndingReminderEmail({
          to: user.email,
          locale,
          firstName: user.name,
          planName: (locale === 'en' ? plan.nameEn : plan.nameTr) || plan.nameTr,
          periodEnd: renewsAt,
          daysLeft: daysLeftUntil(renewsAt, now),
          cycle,
          renewUrl,
          businessCount: user._count.restaurants,
          lapseModules: { closing: modulesClosingOn(user.restaurants, []), kept: modulesPinnedOn(user.restaurants) },
          variant,
        });

        if (!ok) {
          summary.failed++;
          await notifyOpsOfMailFailure({
            template: `lifecycle:${type}`,
            recipient: user.email,
            reason: 'send_failed',
            userLocale: locale,
            metadata: { userId: user.id, periodEnd: renewsAt.toISOString() },
          });
          continue;
        }

        await recordSent({ userId: user.id, type, metadata: { periodEnd: renewsAt.toISOString() } });
        if (variant === '1d') summary.sent1d++;
        else summary.sent7d++;
      } catch (err) {
        summary.failed++;
        console.error('[plan-ending-reminders] row failed', {
          userId: sub.userId,
          errName: err instanceof Error ? err.name : 'unknown',
        });
      }
    }
  } catch (err) {
    console.error('[plan-ending-reminders] run failed', {
      errName: err instanceof Error ? err.name : 'unknown',
    });
    Sentry.captureException(err, { tags: { cron: 'lifecycle-emails', job: 'plan-ending-reminders' } });
  }

  return summary;
}
