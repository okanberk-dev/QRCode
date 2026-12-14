// First-week return reminder (CLAUDE.md §19.5, lifecycle type `week1_return`).
//
// Once per owner: an account 3–8 days old that has not opened the panel since
// its first day (`users.last_panel_seen_at`, src/lib/panel-activity.ts) gets
// one mail matching where it stopped:
//   setup   — no business yet → continue the onboarding wizard;
//   qr      — business, no QR rating yet → open the QR page (skipped when the
//             owner already got first_feedback_tips, which says the same);
//   ratings — ratings came in → see them in the panel.
// Runs inside the daily lifecycle run (runLifecycleEmails), so the admin
// "run now" button covers it too. Accounts created before WEEK1_RULE_SINCE are
// never mailed: the activity signal did not exist before then.

import { prisma } from '@/lib/prisma';
import { MAIL_SEND_GAP_MS, sendResendEmail } from '@/lib/email-internal';
import { alreadySent, recordSent } from '@/lib/email/lifecycle';
import { renderWeek1Return, type Week1Variant } from '@/lib/email/templates/week1-return';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Rule start: the day `last_panel_seen_at` began to be written. */
export const WEEK1_RULE_SINCE = new Date('2026-12-14T00:00:00Z');
export const WEEK1_MIN_DAYS = 3;
export const WEEK1_MAX_DAYS = 8;

/** Did this account come back to the panel after its first day? */
export function returnedAfterFirstDay(createdAt: Date, lastPanelSeenAt: Date | null): boolean {
  return lastPanelSeenAt !== null && lastPanelSeenAt.getTime() >= createdAt.getTime() + DAY_MS;
}

/** In the 3–8 day window, created after the rule start and not back since day one. */
export function isWeek1Candidate(
  account: { createdAt: Date; lastPanelSeenAt: Date | null },
  now: Date = new Date(),
): boolean {
  if (account.createdAt.getTime() < WEEK1_RULE_SINCE.getTime()) return false;
  const age = now.getTime() - account.createdAt.getTime();
  if (age < WEEK1_MIN_DAYS * DAY_MS || age > WEEK1_MAX_DAYS * DAY_MS) return false;
  return !returnedAfterFirstDay(account.createdAt, account.lastPanelSeenAt);
}

export function week1Variant(hasBusiness: boolean, ratings: number): Week1Variant {
  if (!hasBusiness) return 'setup';
  return ratings > 0 ? 'ratings' : 'qr';
}

export function week1CtaPath(variant: Week1Variant, locale: 'tr' | 'en', restaurantId: string | null): string {
  const scope = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
  if (variant === 'setup') return `/${locale}/onboarding`;
  if (variant === 'qr') return `/${locale}/dashboard/qr${scope}`;
  return `/${locale}/dashboard/feedbacks${scope}`;
}

export interface Week1Io {
  alreadySent: typeof alreadySent;
  recordSent: typeof recordSent;
  send: (args: Parameters<typeof sendResendEmail>[0]) => Promise<boolean>;
  sleep: (ms: number) => Promise<void>;
}

const DEFAULT_IO: Week1Io = {
  alreadySent,
  recordSent,
  send: sendResendEmail,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
};

export interface Week1Summary {
  candidates: number;
  sent: number;
  skipped: number;
  failures: number;
}

export async function runWeek1Reminders(
  opts: { now?: Date; appUrl?: string; io?: Partial<Week1Io> } = {},
): Promise<Week1Summary> {
  const now = opts.now ?? new Date();
  const appUrl = (opts.appUrl ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.buaze.com').replace(/\/+$/, '');
  const io: Week1Io = { ...DEFAULT_IO, ...opts.io };

  const oldest = new Date(Math.max(now.getTime() - WEEK1_MAX_DAYS * DAY_MS, WEEK1_RULE_SINCE.getTime()));
  const newest = new Date(now.getTime() - WEEK1_MIN_DAYS * DAY_MS);
  const summary: Week1Summary = { candidates: 0, sent: 0, skipped: 0, failures: 0 };
  if (newest.getTime() <= oldest.getTime()) return summary;

  const users = await prisma.user.findMany({
    where: {
      role: 'restaurant_owner',
      isActive: true,
      scheduledDeletionAt: null,
      createdAt: { gte: oldest, lte: newest },
    },
    select: {
      id: true,
      email: true,
      name: true,
      locale: true,
      createdAt: true,
      lastPanelSeenAt: true,
      restaurants: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: { id: true, name: true },
      },
    },
    take: 500,
  });
  const candidates = users.filter((u) => u.email && isWeek1Candidate(u, now));
  summary.candidates = candidates.length;
  if (candidates.length === 0) return summary;

  const restaurantIds = candidates.flatMap((u) => u.restaurants.map((r) => r.id));
  const ratingGroups = restaurantIds.length
    ? await prisma.feedback.groupBy({
        by: ['restaurantId'],
        where: { restaurantId: { in: restaurantIds } },
        _count: { _all: true },
      })
    : [];
  const ratingsByRestaurant = new Map(ratingGroups.map((g) => [g.restaurantId, g._count._all]));

  let sentBefore = false;
  for (const user of candidates) {
    const restaurant = user.restaurants[0] ?? null;
    const ratings = restaurant ? (ratingsByRestaurant.get(restaurant.id) ?? 0) : 0;
    const variant = week1Variant(restaurant !== null, ratings);
    const locale: 'tr' | 'en' = user.locale === 'en' ? 'en' : 'tr';
    try {
      if (await io.alreadySent({ userId: user.id, type: 'week1_return' })) {
        summary.skipped++;
        continue;
      }
      if (variant === 'qr' && (await io.alreadySent({ userId: user.id, type: 'first_feedback_tips' }))) {
        summary.skipped++;
        continue;
      }
      const mail = renderWeek1Return(
        {
          firstName: user.name,
          variant,
          restaurantName: restaurant?.name ?? null,
          ratings,
          ctaUrl: `${appUrl}${week1CtaPath(variant, locale, restaurant?.id ?? null)}`,
        },
        locale,
      );
      if (sentBefore) await io.sleep(MAIL_SEND_GAP_MS);
      const ok = await io.send({
        to: user.email,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        template: 'week1-return',
        locale,
        logMetadata: { userId: user.id, restaurantId: restaurant?.id ?? null, variant },
      });
      sentBefore = true;
      if (!ok) {
        summary.failures++;
        continue;
      }
      await io.recordSent({ userId: user.id, restaurantId: restaurant?.id ?? null, type: 'week1_return' });
      summary.sent++;
    } catch (err) {
      summary.failures++;
      console.error('[week1-return] failed', { userId: user.id, errorName: err instanceof Error ? err.name : typeof err });
    }
  }
  return summary;
}
