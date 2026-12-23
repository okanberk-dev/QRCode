import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { after } from 'next/server';
import { revalidatePublicMenu } from '@/lib/restaurant-revalidate';

import {
  MEMBERSHIP_MODULES,
  PLAN_MODULES,
  isMembershipModule,
  moduleSwitches,
  normalizeModuleKeys,
  type PlanModuleField,
} from '@/lib/plan-modules-catalog';
import { readModuleOverrides, switchesWithOverrides } from '@/lib/module-overrides';
import { noteDoorChange, syncDoorPauses } from '@/lib/attendance-pauses';
import { FREE_TIER } from '@/lib/free-tier';

/**
 * Public menus refresh after the response: `revalidatePath` is refused while a
 * page renders (the dashboard layout applies paid-trial modules lazily), but
 * allowed in `after()`. Outside a request it runs at once.
 */
function refreshMenusLater(slugs: readonly string[]): void {
  if (slugs.length === 0) return;
  const run = () => {
    for (const slug of slugs) revalidatePublicMenu(slug);
  };
  try {
    after(run);
  } catch {
    run();
  }
}

export {
  PLAN_MODULES,
  isPlanModuleKey,
  moduleSwitches,
  normalizeModuleKeys,
  type PlanModuleKey,
} from '@/lib/plan-modules-catalog';

/**
 * Modules an active subscriber gets: the plan's own modules, the paid add-on
 * modules (src/lib/module-addons.ts) and the ones every subscription brings
 * (MEMBERSHIP_MODULES), catalogue order.
 */
export function ownerModuleKeys(planKeys: readonly string[], addonKeys: readonly string[] | null | undefined): string[] {
  return normalizeModuleKeys([...planKeys, ...(addonKeys ?? []), ...MEMBERSHIP_MODULES]);
}

/** `User.plan` values of a paying owner (card or admin-billed). */
export const PAID_USER_PLANS = ['monthly', 'yearly', 'enterprise'] as const;

export function isPaidUserPlan(plan: string | null | undefined): boolean {
  return (PAID_USER_PLANS as readonly string[]).includes(plan ?? '');
}

/**
 * Opens what every paid membership includes (MEMBERSHIP_MODULES) where no
 * package decides the modules: a contract an admin billed without a package,
 * a plan whose switches are set by hand. Only opens, never closes; a switch an
 * admin pinned keeps its value. Returns the number of businesses changed.
 */
export async function openMembershipModules(userId: string): Promise<number> {
  const opened = new Set<string>();
  for (const { key, field } of PLAN_MODULES) {
    if (!isMembershipModule(key)) continue;
    const closed = await prisma.restaurant.findMany({ where: { userId, [field]: false }, select: { id: true, moduleOverrides: true } });
    const ids = closed.filter((r) => !(key in readModuleOverrides(r.moduleOverrides))).map((r) => r.id);
    if (ids.length > 0) await prisma.restaurant.updateMany({ where: { id: { in: ids } }, data: { [field]: true } });
    ids.forEach((id) => opened.add(id));
  }
  if (opened.size > 0) await noteDoorChange({ userId });
  return opened.size;
}

/**
 * True while the owner's 14-day trial has days left. An owner who pays during
 * the trial keeps every trial module until then (user decision, 2026-12): the
 * package and its paid add-ons are applied at the trial end
 * (applyModulesAfterPaidTrial).
 */
export function trialStillRunning(trialEndsAt: Date | null | undefined, now: Date = new Date()): boolean {
  return !!trialEndsAt && trialEndsAt.getTime() > now.getTime();
}

/**
 * Applies the owner's current plan (and the add-on modules paid by card) to
 * all of their businesses. No-op when the owner has no paid plan or the trial
 * is still running (the trial switches stay until the trial end). A paid
 * subscription whose package does not manage modules only opens what every
 * membership includes. Returns the number of businesses updated.
 */
export async function applyPlanModulesForOwner(userId: string, now: Date = new Date()): Promise<number> {
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true, trialEndsAt: true } });
  if (trialStillRunning(owner?.trialEndsAt, now)) return 0;
  const sub = await prisma.billingSubscription.findUnique({
    where: { userId },
    select: {
      status: true,
      source: true,
      addonModules: true,
      subscriptionPlan: { select: { modulesManaged: true, moduleKeys: true } },
    },
  });
  if (sub?.status !== 'active') return 0;
  const plan = sub.subscriptionPlan;
  // An 'active' row can also belong to an owner an admin put on the free plan.
  if (!plan?.modulesManaged) return isPaidUserPlan(owner?.plan) ? openMembershipModules(userId) : 0;
  // Add-ons are sold and paid by card only; an admin-billed (manual) subscription gets the plan's modules.
  const addons = sub.source === 'paynkolay' ? sub.addonModules : [];
  return applyModuleKeysForOwner(userId, ownerModuleKeys(plan.moduleKeys, addons));
}

/**
 * Sets every business of the owner to exactly these modules. With
 * `onlyIfPlan`, the owner's `User.plan` is locked and checked first, and
 * nothing changes when it differs: the free plan (src/lib/free-tier-server.ts)
 * must never switch modules off after a payment has already moved the owner
 * to a paid plan.
 */
export async function applyModuleKeysForOwner(
  userId: string,
  keys: readonly string[],
  opts: { onlyIfPlan?: string } = {},
): Promise<number> {
  const restaurants = await prisma.$transaction(async (tx) => {
    if (opts.onlyIfPlan) {
      const rows = await tx.$queryRaw<{ plan: string }[]>`SELECT "plan" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
      if (rows[0]?.plan !== opts.onlyIfPlan) return [];
    }
    return applyModuleSwitchesInTx(tx, userId, keys);
  });
  for (const r of restaurants) revalidatePublicMenu(r.slug);
  return restaurants.length;
}

/**
 * The module write itself, inside the caller's transaction (the free plan
 * move flips `User.plan` and the switches together). Switches an admin pinned
 * by hand (`moduleOverrides`, src/lib/module-overrides.ts) keep their value.
 * Returns the owner's businesses; the caller refreshes their public menus
 * after commit.
 */
export async function applyModuleSwitchesInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  keys: readonly string[],
): Promise<{ id: string; slug: string }[]> {
  const rows = await tx.restaurant.findMany({
    where: { userId },
    select: { id: true, slug: true, moduleOverrides: true },
  });
  if (rows.length === 0) return [];
  const plain = rows.filter((r) => Object.keys(readModuleOverrides(r.moduleOverrides)).length === 0);
  const pinned = rows.filter((r) => !plain.includes(r));
  const writes: { ids: string[]; switches: Record<PlanModuleField, boolean> }[] = [];
  if (plain.length > 0) writes.push({ ids: plain.map((r) => r.id), switches: moduleSwitches(keys) });
  for (const r of pinned) {
    writes.push({ ids: [r.id], switches: switchesWithOverrides(keys, readModuleOverrides(r.moduleOverrides)) });
  }
  for (const w of writes) {
    await tx.restaurant.updateMany({
      where: { id: { in: w.ids } },
      // Turning the menu off also unpublishes it (same rule as the admin switch).
      data: w.switches.menuEnabled ? w.switches : { ...w.switches, menuPublished: false },
    });
    // Pulse AI off: pending drafts would keep showing in the inbox.
    if (!w.switches.pulseAiEnabled) {
      await tx.feedbackAiDraft.deleteMany({ where: { feedback: { restaurantId: { in: w.ids } } } });
    }
  }
  await syncDoorPauses({ userId }, new Date(), tx);
  return rows.map((r) => ({ id: r.id, slug: r.slug }));
}

/**
 * The modules the owner's plan gives right now, for "Pakete döndür": the
 * trial (every module but Google replies) while it runs, an active package
 * that manages modules (+ card add-ons), or the free plan's (none). Null when
 * nothing decides (a package that does not manage modules): the switch stays.
 */
export async function planModuleKeysFor(userId: string, now: Date = new Date()): Promise<string[] | null> {
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true, trialEndsAt: true } });
  if (!owner) return null;
  if (trialStillRunning(owner.trialEndsAt, now) || (owner.plan === 'trial' && !owner.trialEndsAt)) {
    return PLAN_MODULES.filter((m) => m.key !== 'googleReviews').map((m) => m.key);
  }
  const sub = await prisma.billingSubscription.findUnique({
    where: { userId },
    select: { status: true, source: true, addonModules: true, subscriptionPlan: { select: { modulesManaged: true, moduleKeys: true } } },
  });
  if (sub?.status === 'active' && sub.subscriptionPlan?.modulesManaged) {
    return ownerModuleKeys(sub.subscriptionPlan.moduleKeys, sub.source === 'paynkolay' ? sub.addonModules : []);
  }
  if (owner.plan === 'free' || owner.plan === 'expired') return [...FREE_TIER.moduleKeys];
  return null;
}

/**
 * The owner paid during the trial and the trial has now ended: apply the
 * package and its card add-ons once, then clear `User.trialEndsAt` (from then
 * on every day is paid for). The subscription row, then the owner row, are
 * locked (the settle / free plan order), so two callers (cron sweep and the
 * dashboard layout) cannot both apply; the second sees the cleared trial end.
 * Returns the number of businesses updated (0 when the paid owner had nothing
 * to apply: the trial end is still cleared), or null when nothing was due.
 */
export async function applyModulesAfterPaidTrial(userId: string, now: Date = new Date()): Promise<number | null> {
  const slugs = await prisma.$transaction(async (tx) => {
    const subs = await tx.$queryRaw<{ status: string; source: string | null; addon_modules: string[] | null; subscription_plan_id: string | null }[]>`
      SELECT "status", "source", "addon_modules", "subscription_plan_id"
      FROM "billing_subscriptions" WHERE "user_id" = ${userId} FOR UPDATE`;
    const users = await tx.$queryRaw<{ plan: string | null; trial_ends_at: Date | null }[]>`
      SELECT "plan", "trial_ends_at" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
    const sub = subs[0];
    const user = users[0];
    if (!user || !user.trial_ends_at || trialStillRunning(user.trial_ends_at, now)) return null;
    // Unpaid trials are the free plan sweep's (moveLapsedOwnerToFree).
    if (!isPaidUserPlan(user.plan)) return null;
    const plan =
      sub && sub.status === 'active' && sub.subscription_plan_id
        ? await tx.subscriptionPlan.findUnique({
            where: { id: sub.subscription_plan_id },
            select: { modulesManaged: true, moduleKeys: true },
          })
        : null;
    // The trial end is cleared even when there is nothing to apply (no subscription row, no plan, a plan that
    // does not manage modules): otherwise the dashboard layout would run this locking transaction on every render.
    const list =
      sub && plan?.modulesManaged
        ? await applyModuleSwitchesInTx(tx, userId, ownerModuleKeys(plan.moduleKeys, sub.source === 'paynkolay' ? sub.addon_modules ?? [] : []))
        : [];
    await tx.user.update({ where: { id: userId }, data: { trialEndsAt: null }, select: { id: true } });
    return list.map((r) => r.slug);
  });
  if (!slugs) return null;
  refreshMenusLater(slugs);
  return slugs.length;
}

/**
 * Daily sweep (lifecycle cron): owners who paid during the trial and whose
 * trial has ended. Bounded batch; one failure does not stop the others; logs
 * ids only (CLAUDE.md §37.7).
 */
export async function applyModulesAfterPaidTrials(
  now: Date = new Date(),
  limit = 200,
): Promise<{ checked: number; applied: number; failed: number }> {
  const due = await prisma.$queryRaw<{ id: string }[]>`
    SELECT u."id" FROM "users" u
    JOIN "billing_subscriptions" s ON s."user_id" = u."id"
    JOIN "subscription_plans" p ON p."id" = s."subscription_plan_id"
    WHERE u."trial_ends_at" IS NOT NULL AND u."trial_ends_at" <= ${now}
      AND u."plan" IN ('monthly', 'yearly', 'enterprise')
      AND s."status" = 'active' AND p."modules_managed" = true
    ORDER BY u."trial_ends_at" ASC
    LIMIT ${limit}`;
  let applied = 0;
  let failed = 0;
  for (const row of due) {
    try {
      if ((await applyModulesAfterPaidTrial(row.id, now)) !== null) applied += 1;
    } catch (err) {
      failed += 1;
      console.error('[plan-modules] paid trial modules not applied', {
        userId: row.id,
        code: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { checked: due.length, applied, failed };
}

/** Re-applies a plan to every active subscriber after the plan was edited. */
export async function applyPlanModulesForPlan(planId: string): Promise<number> {
  const subs = await prisma.billingSubscription.findMany({
    where: { subscriptionPlanId: planId, status: 'active' },
    select: { userId: true },
    take: 2000,
  });
  let total = 0;
  for (const s of subs) total += await applyPlanModulesForOwner(s.userId);
  return total;
}
