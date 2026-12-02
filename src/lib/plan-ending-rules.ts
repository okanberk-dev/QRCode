import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';

/**
 * "Paket süreniz doluyor" timing rules (pure, no Prisma). A paid PayNKolay
 * period is one month or one year and is never charged automatically
 * (CLAUDE.md §44), so the owner gets at most two reminders per period:
 *   - `7d`: while the period ends in more than 2 and at most 7 days,
 *   - `1d`: in the last 2 days.
 * The daily lifecycle cron calls runPlanEndingReminders
 * (src/lib/plan-ending-reminders.ts), which uses these helpers.
 */

export type PlanEndingVariant = '7d' | '1d';
export type PlanEndingLogType = 'plan_ending_7d' | 'plan_ending_1d';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Reminders start this many days before the period end. */
export const PLAN_ENDING_WINDOW_DAYS = 7;
/** The last-call reminder covers the final this-many days. */
export const PLAN_ENDING_LAST_CALL_DAYS = 2;

/** Which reminder is due now for a period ending at `renewsAt`; null outside the window or after the end. */
export function planEndingReminderDue(renewsAt: Date, now: Date): PlanEndingVariant | null {
  const left = renewsAt.getTime() - now.getTime();
  if (!Number.isFinite(left) || left <= 0) return null;
  if (left > PLAN_ENDING_WINDOW_DAYS * DAY_MS) return null;
  return left <= PLAN_ENDING_LAST_CALL_DAYS * DAY_MS ? '1d' : '7d';
}

export function planEndingLogType(variant: PlanEndingVariant): PlanEndingLogType {
  return variant === '1d' ? 'plan_ending_1d' : 'plan_ending_7d';
}

/** Whole days until the period end, rounded up and never below 1 (an hour left still reads "1 gün"). */
export function daysLeftUntil(renewsAt: Date, now: Date): number {
  const left = renewsAt.getTime() - now.getTime();
  if (!Number.isFinite(left) || left <= 0) return 1;
  return Math.max(1, Math.ceil(left / DAY_MS));
}

/**
 * True when a lifecycle log row already covers this period: same type and
 * `metadata.periodEnd` equal to the period end (ISO string).
 */
export function reminderAlreadySent(
  logs: readonly { type: string; metadata: unknown }[],
  type: PlanEndingLogType,
  periodEnd: Date,
): boolean {
  const iso = periodEnd.toISOString();
  return logs.some((log) => {
    if (log.type !== type) return false;
    const meta = log.metadata;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return false;
    return (meta as Record<string, unknown>).periodEnd === iso;
  });
}

export interface PlanEndingRenewUrlInput {
  appUrl: string;
  locale: 'tr' | 'en';
  planId: string;
  cycle: 'monthly' | 'yearly';
  /** BillingSubscription.extraBusinesses; added as `&extra=n` when above 0. */
  extraBusinesses?: number | null;
  /** BillingSubscription.addonModules; added as `&modules=a,b` so the renewal keeps them. */
  addonModules?: readonly string[] | null;
  /** False when the plan can no longer be bought by card (inactive, manual, no TL price). */
  purchasable: boolean;
}

/**
 * The "Süreyi uzat" link: the PayNKolay checkout for the same plan, cycle and
 * extra businesses (it sends a signed-out owner through sign-in first). A
 * plan that can no longer be bought by card links to the pricing page.
 */
export function planEndingRenewUrl(input: PlanEndingRenewUrlInput): string {
  const base = input.appUrl.replace(/\/+$/, '');
  if (!input.purchasable) return `${base}/${input.locale}/pricing`;
  const extra = Math.floor(Number(input.extraBusinesses ?? 0));
  return `${base}${paynkolayCheckoutHref({
    planId: input.planId,
    cycle: input.cycle,
    locale: input.locale,
    extra: Number.isFinite(extra) && extra > 0 ? extra : 0,
    modules: normalizeModuleKeys(input.addonModules ?? []),
  })}`;
}
