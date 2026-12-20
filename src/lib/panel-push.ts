/**
 * Owner panel notifications (CLAUDE.md §66): a panel user turns them on per
 * browser / phone; Buaze sends only low-rating alerts — a 1–3★ rating from
 * the QR form and a new 1–3★ Google review. Server only; sending is best
 * effort and never blocks the request that triggered it.
 *
 * Recipients of a business: its owner and the active team members whose
 * scope includes it (the same rule as `getTeamMemberScope`). The device
 * subscription is the opt-in; the e-mail preference does not gate pushes.
 */
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { sendWebPush, vapidKeys, type PushMessage } from '@/lib/web-push';

/** A Google review is pushed at most once within this window (§54 alert window). */
const GOOGLE_PUSH_ONCE_MS = 3 * 24 * 60 * 60 * 1000;

/** Most subscriptions kept per panel user (one per browser / phone). */
export const PANEL_PUSH_PER_USER = 10;

export type PanelPushLocale = 'tr' | 'en';

export function panelPushLocale(value: unknown): PanelPushLocale {
  return value === 'en' ? 'en' : 'tr';
}

// ─── pure helpers (tested) ───────────────────────────────────────────────

/** One-line excerpt for a lock screen: whitespace collapsed, ≤ max chars. */
export function pushSnippet(text: string | null | undefined, max = 90): string {
  if (typeof text !== 'string') return '';
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** Does a team member's `locations` value cover this business? (null / [] = all) */
export function teamMemberCovers(locations: unknown, restaurantId: string): boolean {
  if (locations === null || locations === undefined) return true;
  if (!Array.isArray(locations)) return false;
  const pinned = locations.filter((x): x is string => typeof x === 'string');
  return pinned.length === 0 || pinned.includes(restaurantId);
}

const stars = (rating: number) => `${Math.max(1, Math.min(5, Math.round(rating)))}★`;

/** QR form rating. The customer's name is left out (lock screens are seen by others). */
export function lowRatingPushMessage(input: {
  locale: PanelPushLocale;
  restaurantId: string;
  restaurantName: string;
  feedbackId: string;
  rating: number;
  comment: string | null;
}): PushMessage {
  const tr = input.locale === 'tr';
  const snippet = pushSnippet(input.comment);
  return {
    title: tr ? `Düşük puan · ${input.restaurantName}` : `Low rating · ${input.restaurantName}`,
    body: snippet
      ? `${stars(input.rating)} · ${snippet}`
      : tr
        ? `${stars(input.rating)} · Müşteri yorum yazmadı. Ayrıntı için dokunun.`
        : `${stars(input.rating)} · No comment. Tap for details.`,
    url: `/${input.locale}/dashboard/feedbacks?focus=${encodeURIComponent(input.feedbackId)}&restaurantId=${encodeURIComponent(input.restaurantId)}`,
    icon: '/panel-icon-192.png',
    tag: `feedback-${input.feedbackId}`,
  };
}

/** New low Google review. The tag repeats per review, so a resend replaces it. */
export function googleReviewPushMessage(input: {
  locale: PanelPushLocale;
  restaurantId: string;
  restaurantName: string;
  reviewId: string;
  rating: number;
  comment: string | null;
}): PushMessage {
  const tr = input.locale === 'tr';
  const snippet = pushSnippet(input.comment);
  return {
    title: tr ? `Google yorumu · ${input.restaurantName}` : `Google review · ${input.restaurantName}`,
    body: snippet
      ? `${stars(input.rating)} · ${snippet}`
      : tr
        ? `${stars(input.rating)} · Yorum metni yok. Ayrıntı için dokunun.`
        : `${stars(input.rating)} · No text. Tap for details.`,
    url: `/${input.locale}/dashboard/google-reviews?restaurantId=${encodeURIComponent(input.restaurantId)}`,
    icon: '/panel-icon-192.png',
    tag: `google-${input.reviewId}`,
  };
}

export function testPushMessage(locale: PanelPushLocale): PushMessage {
  const tr = locale === 'tr';
  return {
    title: 'Buaze',
    body: tr
      ? 'Bildirimler açık. Düşük puan geldiğinde burada göreceksiniz.'
      : 'Notifications are on. You will see low ratings here.',
    url: `/${locale}/dashboard`,
    icon: '/panel-icon-192.png',
    tag: 'panel-test',
  };
}

// ─── subscriptions ───────────────────────────────────────────────────────

export async function savePanelPushSubscription(
  userId: string,
  sub: { endpoint: string; p256dh: string; auth: string },
  locale: PanelPushLocale,
): Promise<void> {
  // One browser = one panel user: a browser that signs in as another
  // account and turns notifications on must stop getting the previous
  // account's alerts (shared till tablet, staff change).
  await prisma.$transaction([
    prisma.panelPushSubscription.deleteMany({ where: { endpoint: sub.endpoint, userId: { not: userId } } }),
    prisma.panelPushSubscription.upsert({
      where: { userId_endpoint: { userId, endpoint: sub.endpoint } },
      create: { userId, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth, locale },
      update: { p256dh: sub.p256dh, auth: sub.auth, locale },
    }),
  ]);
  const rows = await prisma.panelPushSubscription.findMany({
    where: { userId },
    orderBy: [{ lastSentAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    select: { id: true },
  });
  const extra = rows.slice(PANEL_PUSH_PER_USER).map((r) => r.id);
  if (extra.length > 0) await prisma.panelPushSubscription.deleteMany({ where: { id: { in: extra } } });
}

export async function deletePanelPushSubscription(userId: string, endpoint: string): Promise<void> {
  await prisma.panelPushSubscription.deleteMany({ where: { userId, endpoint } });
}

interface SubRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string;
}

/** Sends one message per subscription; drops the ones the push service says are gone. */
async function deliver(subs: SubRow[], build: (locale: PanelPushLocale) => PushMessage): Promise<number> {
  let sent = 0;
  const gone: string[] = [];
  const ok: string[] = [];
  for (const sub of subs) {
    const result = await sendWebPush(sub, build(panelPushLocale(sub.locale)), { ttlSeconds: 12 * 3600 });
    if (result === 'sent') {
      sent += 1;
      ok.push(sub.id);
    }
    if (result === 'gone') gone.push(sub.id);
  }
  if (gone.length > 0) await prisma.panelPushSubscription.deleteMany({ where: { id: { in: gone } } });
  if (ok.length > 0) {
    await prisma.panelPushSubscription.updateMany({ where: { id: { in: ok } }, data: { lastSentAt: new Date() } });
  }
  return sent;
}

/** Test message to every device of one panel user. */
export async function pushToPanelUser(userId: string, message: (locale: PanelPushLocale) => PushMessage): Promise<number> {
  if (!vapidKeys()) return 0;
  const subs = await prisma.panelPushSubscription.findMany({
    where: { userId },
    select: { id: true, endpoint: true, p256dh: true, auth: true, locale: true },
  });
  return deliver(subs, message);
}

/**
 * Every device of the panel users who can see this business. Paused
 * businesses and owners scheduled for deletion get nothing.
 */
async function recipientSubscriptions(restaurantId: string): Promise<{ restaurantName: string; subs: SubRow[] } | null> {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: {
      name: true,
      isActive: true,
      userId: true,
      user: { select: { isActive: true, deactivatedAt: true, scheduledDeletionAt: true } },
    },
  });
  if (!restaurant || !restaurant.isActive || !restaurant.userId) return null;
  const owner = restaurant.user;
  if (!owner || !owner.isActive || owner.deactivatedAt || owner.scheduledDeletionAt) return null;

  const members = await prisma.teamMember.findMany({
    where: { ownerId: restaurant.userId, status: 'active' },
    select: { email: true, locations: true },
  });
  const emails = members
    .filter((m) => teamMemberCovers(m.locations, restaurantId))
    .map((m) => m.email.trim().toLowerCase())
    .filter(Boolean);

  const subs = await prisma.panelPushSubscription.findMany({
    where: {
      OR: [
        { userId: restaurant.userId },
        ...(emails.length > 0
          ? [{ user: { role: 'team_member', isActive: true, email: { in: emails, mode: 'insensitive' as const } } }]
          : []),
      ],
    },
    select: { id: true, endpoint: true, p256dh: true, auth: true, locale: true },
    take: 50,
  });
  return { restaurantName: restaurant.name, subs };
}

/** 1–3★ rating from the QR form. */
export async function notifyLowRatingPush(input: {
  restaurantId: string;
  feedbackId: string;
  rating: number;
  comment: string | null;
}): Promise<number> {
  if (!vapidKeys() || input.rating > 3) return 0;
  try {
    const target = await recipientSubscriptions(input.restaurantId);
    if (!target || target.subs.length === 0) return 0;
    return await deliver(target.subs, (locale) =>
      lowRatingPushMessage({ ...input, locale, restaurantName: target.restaurantName }),
    );
  } catch (err) {
    console.error('[panel-push] low rating push failed', {
      restaurantId: input.restaurantId,
      errorName: err instanceof Error ? err.name : typeof err,
    });
    return 0;
  }
}

/** New low Google reviews of one business (already claimed by the alert code). */
export async function notifyGoogleReviewsPush(
  restaurantId: string,
  reviews: Array<{ id: string; rating: number | null; text: string | null }>,
): Promise<number> {
  if (!vapidKeys() || reviews.length === 0) return 0;
  try {
    // A review released after a failed mail is claimed again an hour later:
    // push it only the first time (window = the 3-day alert window).
    const fresh: typeof reviews = [];
    for (const review of reviews) {
      const once = await rateLimit(`panel-push:google:${review.id}`, 1, GOOGLE_PUSH_ONCE_MS);
      if (once.allowed) fresh.push(review);
    }
    reviews = fresh;
    if (reviews.length === 0) return 0;
    const target = await recipientSubscriptions(restaurantId);
    if (!target || target.subs.length === 0) return 0;
    let sent = 0;
    // At most 3 separate alerts; a burst (first sync of a busy day) ends in one summary.
    const shown = reviews.slice(0, 3);
    for (const review of shown) {
      sent += await deliver(target.subs, (locale) =>
        googleReviewPushMessage({
          locale,
          restaurantId,
          restaurantName: target.restaurantName,
          reviewId: review.id,
          rating: review.rating ?? 3,
          comment: review.text,
        }),
      );
    }
    const rest = reviews.length - shown.length;
    if (rest > 0) {
      sent += await deliver(target.subs, (locale) => ({
        title: locale === 'tr' ? `Google yorumu · ${target.restaurantName}` : `Google review · ${target.restaurantName}`,
        body:
          locale === 'tr'
            ? `${rest} düşük puanlı Google yorumu daha var.`
            : `${rest} more low-rated Google ${rest === 1 ? 'review' : 'reviews'}.`,
        url: `/${locale}/dashboard/google-reviews?restaurantId=${encodeURIComponent(restaurantId)}`,
        icon: '/panel-icon-192.png',
        tag: `google-more-${restaurantId}`,
      }));
    }
    return sent;
  } catch (err) {
    console.error('[panel-push] google push failed', {
      restaurantId,
      errorName: err instanceof Error ? err.name : typeof err,
    });
    return 0;
  }
}
