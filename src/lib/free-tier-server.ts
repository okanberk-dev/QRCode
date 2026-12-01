import { prisma } from '@/lib/prisma';
import { FREE_PLAN, FREE_TIER, freeTierEligible } from '@/lib/free-tier';
import { applyModuleKeysForOwner } from '@/lib/plan-modules';
import { planLapse, type PlanState } from '@/lib/workspace-access';
import { findWorkspaceOwnerPlan } from '@/lib/workspace-access-server';

/**
 * Moves owners whose trial or paid card period ended to the free plan
 * (CLAUDE.md §15.2, src/lib/free-tier.ts). Runs lazily when such an owner
 * opens the panel (dashboard layout, panel API gate) and in a sweep from the
 * billing and lifecycle crons. An owner with more than one business stays
 * lapsed: the panel sends them to /pricing until they choose a plan.
 */
export type FreeMoveResult = 'moved' | 'not_lapsed' | 'too_many_businesses';

export async function moveLapsedOwnerToFree(userId: string, now: Date = new Date()): Promise<FreeMoveResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, plan: true, trialEndsAt: true, isActive: true, deactivatedAt: true },
  });
  if (!user || user.role !== 'restaurant_owner' || !user.isActive || user.deactivatedAt) return 'not_lapsed';
  if (planLapse(user, now) === null) return 'not_lapsed';
  const businesses = await prisma.restaurant.count({ where: { userId } });
  if (!freeTierEligible(businesses)) return 'too_many_businesses';
  // Conditional on the plan we read: a payment settled in between wins.
  const moved = await prisma.user.updateMany({
    where: { id: userId, plan: user.plan },
    data: { plan: FREE_PLAN },
  });
  if (moved.count === 0) return 'not_lapsed';
  // Paid modules off (menu unpublished, Pulse AI drafts removed, only Google
  // in the review flow). Skipped if a payment moved the owner on meanwhile.
  await applyModuleKeysForOwner(userId, FREE_TIER.moduleKeys, { onlyIfPlan: FREE_PLAN });
  return 'moved';
}

/** Cron sweep: every lapsed owner who fits the free plan moves to it. */
export async function moveLapsedOwnersToFree(
  now: Date = new Date(),
  limit = 500,
): Promise<{ checked: number; moved: number; tooManyBusinesses: number }> {
  const candidates = await prisma.user.findMany({
    where: {
      role: 'restaurant_owner',
      isActive: true,
      deactivatedAt: null,
      OR: [{ plan: 'trial', trialEndsAt: { lt: now } }, { plan: 'expired' }],
    },
    select: { id: true },
    orderBy: { id: 'asc' },
    take: limit,
  });
  let moved = 0;
  let tooManyBusinesses = 0;
  for (const c of candidates) {
    try {
      const result = await moveLapsedOwnerToFree(c.id, now);
      if (result === 'moved') moved += 1;
      else if (result === 'too_many_businesses') tooManyBusinesses += 1;
    } catch (err) {
      console.error('[free-tier] move failed', { userId: c.id, message: (err as Error).message });
    }
  }
  return { checked: candidates.length, moved, tooManyBusinesses };
}

/** Team member of a lapsed workspace: move the workspace owner (one business) to the free plan. */
export async function moveWorkspaceOwnerToFree(memberEmail: string | null | undefined, now: Date = new Date()): Promise<FreeMoveResult> {
  const email = memberEmail?.toLowerCase().trim();
  if (!email) return 'not_lapsed';
  const seat = await prisma.teamMember.findFirst({ where: { email, status: 'active' }, select: { ownerId: true } });
  return seat ? moveLapsedOwnerToFree(seat.ownerId, now) : 'not_lapsed';
}

/**
 * The workspace owner's plan state for a team member signing in, after
 * moving a lapsed one-business workspace to the free plan (so the member is
 * not refused while the cron has not run yet).
 */
export async function workspaceOwnerPlanForSignIn(
  memberEmail: string | null | undefined,
  now: Date = new Date(),
): Promise<PlanState | null> {
  const state = await findWorkspaceOwnerPlan(memberEmail);
  if (state && planLapse(state, now) !== null && (await moveWorkspaceOwnerToFree(memberEmail, now)) === 'moved') {
    return { ...state, plan: FREE_PLAN };
  }
  return state;
}
