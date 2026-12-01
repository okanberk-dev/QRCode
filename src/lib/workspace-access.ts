/**
 * Who may use the owner panel (pure, no Prisma; tests/workspace-access.test.ts).
 *
 * - A workspace owner (`restaurant_owner`) always signs in. When the trial or
 *   a paid card period has ended, a workspace with one business moves to the
 *   free plan (`plan = 'free'`, src/lib/free-tier-server.ts) and keeps the
 *   panel; with more businesses the dashboard layout sends the owner to the
 *   pricing page so they can pay. Refusing the sign-in (the old 402) left a
 *   lapsed owner no way to ever pay.
 * - A team member has no plan of their own (`TEAM_MEMBER_PLAN`, no trial
 *   window): their access follows the workspace owner. While the owner's
 *   trial or plan has ended the member cannot use the panel; they cannot pay
 *   either (checkout is owner only), so sign-in is refused with a clear
 *   message and an existing session sees the "plan ended" notice.
 */

/** `User.plan` of an invited team member: a seat in someone else's workspace. */
export const TEAM_MEMBER_PLAN = 'team';

export type LapseReason = 'trial' | 'plan';

export interface PlanState {
  plan: string | null;
  trialEndsAt: Date | null;
}

export interface AccessUser extends PlanState {
  role: string | null;
}

export type PanelAccess =
  | { open: true }
  | { open: false; who: 'owner' | 'team'; reason: LapseReason };

/** Why this plan no longer opens the panel, or null while it does. */
export function planLapse(state: PlanState, now: Date): LapseReason | null {
  if (state.plan === 'trial' && state.trialEndsAt && state.trialEndsAt.getTime() < now.getTime()) {
    return 'trial';
  }
  if (state.plan === 'expired') return 'plan';
  return null;
}

/**
 * `owner` is the workspace owner's plan state for a team member (null or
 * undefined when it could not be resolved: a revoked seat or a deactivated
 * owner already shows an empty panel through the team scope).
 */
export function panelAccess(
  user: AccessUser,
  owner: PlanState | null | undefined,
  now: Date,
): PanelAccess {
  if (user.role === 'team_member') {
    if (!owner) return { open: true };
    const reason = planLapse(owner, now);
    return reason ? { open: false, who: 'team', reason } : { open: true };
  }
  const reason = planLapse(user, now);
  return reason ? { open: false, who: 'owner', reason } : { open: true };
}

/** Sign-in is refused only for a team member whose workspace has lapsed. */
export function refusesSignIn(
  access: PanelAccess,
): access is Extract<PanelAccess, { open: false }> {
  return !access.open && access.who === 'team';
}

/** The 402 message the sign-in routes return to a member of a lapsed workspace. */
export function teamLapseMessage(reason: LapseReason, locale: 'tr' | 'en' = 'tr'): string {
  if (locale === 'en') {
    return reason === 'trial'
      ? "The business owner's free trial has ended. The panel opens again once the owner chooses a plan."
      : "The business owner's plan has ended. The panel opens again once the owner renews it.";
  }
  return reason === 'trial'
    ? 'İşletme sahibinin ücretsiz deneme süresi sona erdi. Panel, işletme sahibi bir paket seçtiğinde yeniden açılır.'
    : 'İşletme sahibinin paket süresi sona erdi. Panel, işletme sahibi paketi yenilediğinde yeniden açılır.';
}
