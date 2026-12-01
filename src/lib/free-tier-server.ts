import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { MAIL_SEND_GAP_MS } from '@/lib/email-internal';
import { retryFailedFreePlanNotices, sendFreePlanStartedNotice } from '@/lib/free-plan-notice';
import { modulesTurnedOff } from '@/lib/email/templates/free-plan-started';
import { FREE_PLAN, FREE_TIER, freeTierEligible } from '@/lib/free-tier';
import { applyModuleSwitchesInTx } from '@/lib/plan-modules';
import { revalidatePublicMenu } from '@/lib/restaurant-revalidate';
import { planLapse, type PlanState } from '@/lib/workspace-access';
import { findWorkspaceOwnerPlan } from '@/lib/workspace-access-server';

/**
 * Moves owners whose trial or paid card period ended to the free plan
 * (CLAUDE.md §15.2, src/lib/free-tier.ts). Runs lazily when such an owner
 * opens the panel (dashboard layout, panel API gate) and in a sweep from the
 * billing and lifecycle crons. An owner with more than one business stays
 * lapsed: the panel sends them to /pricing until they choose a plan.
 */
export type FreeMoveResult = 'moved' | 'already_free' | 'not_lapsed' | 'too_many_businesses' | 'ineligible';

/**
 * True when the panel can open after a move attempt: moved now, moved by a
 * concurrent request, or no longer lapsed (a payment settled meanwhile).
 */
export function panelOpensAfterMove(result: FreeMoveResult): boolean {
  return result === 'moved' || result === 'already_free' || result === 'not_lapsed';
}

/**
 * How the "Hesabınız ücretsiz pakete geçti" mail goes out after a move:
 * `background` (panel paths: after the response, never slowing the page),
 * `await` (cron sweep: sent in order, spaced for Resend), `none`.
 */
export type FreeMoveNotify = 'background' | 'await' | 'none';

/**
 * Public menus refresh after the response: `revalidatePath` is refused while
 * a page renders (the dashboard layout moves owners lazily), but allowed in
 * `after()`. Outside a request it runs at once.
 */
function refreshMenusLater(slugs: string[]): void {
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

function notifyInBackground(userId: string, reason: 'trial' | 'plan', offModules: string[]): void {
  const send = () => sendFreePlanStartedNotice(userId, reason, { offModules }).then(() => undefined);
  try {
    after(send);
  } catch {
    // Outside a request (scripts, tests): send without waiting; the notice never throws.
    void send();
  }
}

export async function moveLapsedOwnerToFree(
  userId: string,
  now: Date = new Date(),
  notify: FreeMoveNotify = 'background',
): Promise<FreeMoveResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, isActive: true, deactivatedAt: true },
  });
  if (!user || user.role !== 'restaurant_owner' || !user.isActive || user.deactivatedAt) return 'ineligible';
  // One transaction with the owner row locked: a payment settling at the same
  // time either wins (the plan is no longer lapsed) or waits, and the plan
  // flip and the module shutdown commit together.
  const outcome = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ plan: string; trial_ends_at: Date | null }[]>`
      SELECT "plan", "trial_ends_at" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
    const row = rows[0];
    if (!row) return { result: 'ineligible' as const };
    if (row.plan === FREE_PLAN) return { result: 'already_free' as const };
    if (planLapse({ plan: row.plan, trialEndsAt: row.trial_ends_at }, now) === null) {
      return { result: 'not_lapsed' as const };
    }
    const businesses = await tx.restaurant.count({ where: { userId } });
    if (!freeTierEligible(businesses)) return { result: 'too_many_businesses' as const };
    // What was on before the move: the notice lists only the modules that really turn off.
    const switches = await tx.restaurant.findMany({
      where: { userId },
      select: {
        googleReviewManagementEnabled: true,
        pulseAiEnabled: true,
        aiAnalyticsEnabled: true,
        menuEnabled: true,
        surveysEnabled: true,
        loyaltyEnabled: true,
        externalPlatformsEnabled: true,
      },
    });
    const offModules = modulesTurnedOff(switches, FREE_TIER.moduleKeys);
    await tx.user.update({ where: { id: userId }, data: { plan: FREE_PLAN } });
    // Paid modules off: menu unpublished, Pulse AI drafts removed, only Google in the review flow.
    const list = await applyModuleSwitchesInTx(tx, userId, FREE_TIER.moduleKeys);
    return { result: 'moved' as const, fromTrial: row.plan === 'trial', slugs: list.map((r) => r.slug), offModules };
  });
  if (outcome.result !== 'moved') return outcome.result;
  refreshMenusLater(outcome.slugs);
  // The owner is told once what changed (src/lib/free-plan-notice.ts; skipped if a payment came in meanwhile).
  const reason = outcome.fromTrial ? 'trial' : 'plan';
  if (notify === 'await') await sendFreePlanStartedNotice(userId, reason, { offModules: outcome.offModules });
  else if (notify === 'background') notifyInBackground(userId, reason, outcome.offModules);
  return 'moved';
}

/**
 * Cron sweep: every lapsed owner who fits the free plan moves to it. The
 * daily lifecycle sweep also resends notices that failed in the last few
 * days (`retryFailedNotices`); the hourly billing engine leaves that to it.
 */
export async function moveLapsedOwnersToFree(
  now: Date = new Date(),
  limit = 500,
  opts: { retryFailedNotices?: boolean } = {},
): Promise<{ checked: number; moved: number; tooManyBusinesses: number; noticesRetried: number }> {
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
      const result = await moveLapsedOwnerToFree(c.id, now, 'await');
      if (result === 'moved') {
        moved += 1;
        await new Promise((resolve) => setTimeout(resolve, MAIL_SEND_GAP_MS));
      }
      else if (result === 'too_many_businesses') tooManyBusinesses += 1;
    } catch (err) {
      console.error('[free-tier] move failed', { userId: c.id, message: (err as Error).message });
    }
  }
  let noticesRetried = 0;
  if (opts.retryFailedNotices ?? true) {
    noticesRetried = await retryFailedFreePlanNotices(now)
      .then((r) => r.retried)
      .catch((err) => {
        console.error('[free-tier] notice catch-up failed', { message: (err as Error).message });
        return 0;
      });
  }
  return { checked: candidates.length, moved, tooManyBusinesses, noticesRetried };
}

/** Team member of a lapsed workspace: move the workspace owner (one business) to the free plan. */
export async function moveWorkspaceOwnerToFree(memberEmail: string | null | undefined, now: Date = new Date()): Promise<FreeMoveResult> {
  const email = memberEmail?.toLowerCase().trim();
  if (!email) return 'ineligible';
  const seat = await prisma.teamMember.findFirst({ where: { email, status: 'active' }, select: { ownerId: true } });
  return seat ? moveLapsedOwnerToFree(seat.ownerId, now) : 'ineligible';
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
  if (!state || planLapse(state, now) === null) return state;
  const result = await moveWorkspaceOwnerToFree(memberEmail, now);
  if (result === 'moved' || result === 'already_free') return { ...state, plan: FREE_PLAN };
  // A payment settled meanwhile: read the owner's new plan.
  return result === 'not_lapsed' ? findWorkspaceOwnerPlan(memberEmail) : state;
}
