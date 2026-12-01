import { prisma } from '@/lib/prisma';
import { planLapse, type PlanState } from '@/lib/workspace-access';
import { findWorkspaceOwnerPlan } from '@/lib/workspace-access-server';
import { moveLapsedOwnerToFree, moveWorkspaceOwnerToFree, panelOpensAfterMove } from '@/lib/free-tier-server';

/**
 * Server-side paywall for panel APIs (CLAUDE.md §15.2).
 *
 * Owners whose trial or paid period ended can still sign in (they must be
 * able to pay), and the dashboard layout sends them to /pricing. This gate
 * keeps the rest of the panel API closed for them: getPanelActorFromRequest
 * resolves no actor for a lapsed workspace unless the request is for one of
 * the paths below (paying, signing out, data export / account deletion).
 * Team members follow their workspace owner. Admin impersonation is never
 * gated. A database error fails open so a paying owner is never locked out.
 * A lapsed workspace with one business is first moved to the free plan
 * (src/lib/free-tier-server.ts) and stays open.
 */
export const LAPSE_ALLOWED_PREFIXES = [
  '/api/auth/',
  '/api/billing/',
  '/api/account/',
  '/api/user/',
  '/api/team/accept-invite',
  '/billing/',
] as const;

export function isLapseAllowedPath(pathname: string): boolean {
  return LAPSE_ALLOWED_PREFIXES.some((p) => pathname === p.replace(/\/$/, '') || pathname.startsWith(p));
}

export interface LapseLoaders {
  ownerState(userId: string): Promise<PlanState | null>;
  memberOwnerState(email: string | null): Promise<PlanState | null>;
  now(): Date;
  /** Moves the lapsed workspace to the free plan when it fits; true = the panel opens (moved, or paid meanwhile). */
  moveToFree?(userId: string, role: string, email: string | null): Promise<boolean>;
}

const TTL_MS = 30_000;
const MAX_ENTRIES = 5_000;

/** Cached lapse check (30 s per user); exported for tests. */
export function createLapseChecker(loaders: LapseLoaders, ttlMs = TTL_MS) {
  const cache = new Map<string, { lapsed: boolean; until: number }>();
  return async function isWorkspaceLapsed(
    userId: string,
    role: string,
    email: string | null,
  ): Promise<boolean> {
    const nowMs = loaders.now().getTime();
    const hit = cache.get(userId);
    if (hit && hit.until > nowMs) return hit.lapsed;
    let lapsed = false;
    try {
      const state =
        role === 'team_member' ? await loaders.memberOwnerState(email) : await loaders.ownerState(userId);
      lapsed = state ? planLapse(state, loaders.now()) !== null : false;
      if (lapsed && loaders.moveToFree && (await loaders.moveToFree(userId, role, email))) lapsed = false;
    } catch (err) {
      console.warn('[plan-lapse-gate] lookup failed, allowing request', (err as Error).message);
      return false;
    }
    if (cache.size >= MAX_ENTRIES) cache.clear();
    cache.set(userId, { lapsed, until: nowMs + ttlMs });
    return lapsed;
  };
}

export const isWorkspaceLapsed = createLapseChecker({
  ownerState: (userId) =>
    prisma.user.findUnique({ where: { id: userId }, select: { plan: true, trialEndsAt: true } }),
  memberOwnerState: (email) => findWorkspaceOwnerPlan(email),
  now: () => new Date(),
  moveToFree: async (userId, role, email) =>
    panelOpensAfterMove(role === 'team_member' ? await moveWorkspaceOwnerToFree(email) : await moveLapsedOwnerToFree(userId)),
});
