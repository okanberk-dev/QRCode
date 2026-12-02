import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { revalidatePublicMenu } from '@/lib/restaurant-revalidate';

import { moduleSwitches, normalizeModuleKeys } from '@/lib/plan-modules-catalog';

export {
  PLAN_MODULES,
  isPlanModuleKey,
  moduleSwitches,
  normalizeModuleKeys,
  type PlanModuleKey,
} from '@/lib/plan-modules-catalog';

/**
 * Modules an active subscriber gets: the plan's own modules plus the paid
 * add-on modules (src/lib/module-addons.ts), catalogue order.
 */
export function ownerModuleKeys(planKeys: readonly string[], addonKeys: readonly string[] | null | undefined): string[] {
  return normalizeModuleKeys([...planKeys, ...(addonKeys ?? [])]);
}

/**
 * Applies the owner's current plan (and the add-on modules paid by card) to
 * all of their businesses. No-op when the owner has no plan or the plan does
 * not manage modules. Returns the number of businesses updated.
 */
export async function applyPlanModulesForOwner(userId: string): Promise<number> {
  const sub = await prisma.billingSubscription.findUnique({
    where: { userId },
    select: {
      status: true,
      source: true,
      addonModules: true,
      subscriptionPlan: { select: { modulesManaged: true, moduleKeys: true } },
    },
  });
  const plan = sub?.subscriptionPlan;
  if (!plan || !plan.modulesManaged || sub?.status !== 'active') return 0;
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
 * move flips `User.plan` and the switches together). Returns the owner's
 * businesses; the caller refreshes their public menus after commit.
 */
export async function applyModuleSwitchesInTx(
  tx: Prisma.TransactionClient,
  userId: string,
  keys: readonly string[],
): Promise<{ id: string; slug: string }[]> {
  const switches = moduleSwitches(keys);
  const list = await tx.restaurant.findMany({ where: { userId }, select: { id: true, slug: true } });
  if (list.length === 0) return list;
  const ids = list.map((r) => r.id);
  await tx.restaurant.updateMany({
    where: { id: { in: ids } },
    // Turning the menu off also unpublishes it (same rule as the admin switch).
    data: switches.menuEnabled ? switches : { ...switches, menuPublished: false },
  });
  // Pulse AI off: pending drafts would keep showing in the inbox.
  if (!switches.pulseAiEnabled) {
    await tx.feedbackAiDraft.deleteMany({ where: { feedback: { restaurantId: { in: ids } } } });
  }
  return list;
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
