import { prisma } from '@/lib/prisma';
import { MIN_COMMENTS } from '@/lib/analytics-themes';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/** Written feedback this recent feeds the AI topics the owner sees on the panel. */
const AI_TOPIC_DAYS = 30;

/**
 * Which modules that only Premium has this owner really uses (CLAUDE.md
 * §15.2): a loyalty card with members, a reply sent from a Pulse AI draft,
 * enough written feedback for the AI topics while that module is on. Decides
 * which plan is suggested first (suggestPlanFor, src/lib/plan-offer.ts);
 * switches alone say nothing, the trial turns them all on.
 */
export async function loadUsedModules(ownerId: string, enabledModules: readonly string[]): Promise<PlanModuleKey[]> {
  const mine = { restaurant: { userId: ownerId } };
  const [member, aiReply, comments] = await prisma.$transaction([
    prisma.loyaltyMember.findFirst({ where: { program: mine }, select: { id: true } }),
    prisma.feedbackReply.findFirst({ where: { source: 'ai_copilot', feedback: mine }, select: { id: true } }),
    prisma.feedback.count({
      where: {
        ...mine,
        redirected: false,
        comment: { not: null },
        createdAt: { gte: new Date(Date.now() - AI_TOPIC_DAYS * 86_400_000) },
      },
    }),
  ]);
  const used: PlanModuleKey[] = [];
  if (member) used.push('loyalty');
  if (aiReply) used.push('pulseAi');
  if (enabledModules.includes('aiAnalytics') && comments >= MIN_COMMENTS) used.push('aiAnalytics');
  return used;
}
