import { prisma } from '@/lib/prisma';
import type { PlanState } from '@/lib/workspace-access';

/**
 * The workspace owner's plan state for a team member (by their active seat),
 * or null when there is none: no active seat, or the owner is deactivated
 * (same guard as `resolveOwnerUserId`). Two small reads, team members only.
 */
export async function findWorkspaceOwnerPlan(memberEmail: string | null | undefined): Promise<PlanState | null> {
  const email = memberEmail?.toLowerCase().trim();
  if (!email) return null;
  const seat = await prisma.teamMember.findFirst({
    where: { email, status: 'active' },
    select: { ownerId: true },
  });
  if (!seat) return null;
  const owner = await prisma.user.findUnique({
    where: { id: seat.ownerId },
    select: { plan: true, trialEndsAt: true, isActive: true, deactivatedAt: true },
  });
  if (!owner || !owner.isActive || owner.deactivatedAt) return null;
  return { plan: owner.plan, trialEndsAt: owner.trialEndsAt };
}
