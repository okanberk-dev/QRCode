// Owner panel activity signal (CLAUDE.md §19.5): `users.last_panel_seen_at`,
// written by the dashboard layout at most once per hour per user so a busy
// panel adds one tiny UPDATE an hour, not one per page. Not written during
// admin impersonation. Read by the first-week return reminder.

import { prisma } from '@/lib/prisma';

export const PANEL_SEEN_THROTTLE_MS = 60 * 60 * 1000;

/** Records a panel visit unless one was recorded in the last hour. Never throws. */
export async function touchPanelSeen(userId: string, now: Date = new Date()): Promise<void> {
  try {
    await prisma.user.updateMany({
      where: {
        id: userId,
        OR: [{ lastPanelSeenAt: null }, { lastPanelSeenAt: { lt: new Date(now.getTime() - PANEL_SEEN_THROTTLE_MS) } }],
      },
      data: { lastPanelSeenAt: now },
    });
  } catch (err) {
    console.error('[panel-activity] not recorded', { errorName: err instanceof Error ? err.name : typeof err });
  }
}
