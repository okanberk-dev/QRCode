// Lifecycle email idempotency helpers (CLAUDE.md §21.34 + §23.7 Phase 11.30).
//
// `alreadySent` — log kontrol (cooldown opsiyonel, null ise lifetime).
// `recordSent` — log yaz.
//
// Cron her gün çalışır; her user × restaurant + her email type için bu
// helper'lar idempotency garantisini sağlar.

import * as Sentry from '@sentry/nextjs';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

export type LifecycleEmailType =
  | 'qr_not_downloaded'
  | 'first_feedback_tips'
  | 'upgrade_suggestion'
  // Reputation OS Suite — aylık sağlık raporu maili.
  | 'monthly_health_report'
  // Wave C2 (CLAUDE.md §38.194) — weekly cron, 7d cooldown per restaurant.
  | 'rating_drop_alert'
  // Paid card period ends (CLAUDE.md §44, no automatic charge): one mail
  // about a week before and one about a day before, once per period
  // (metadata.periodEnd = BillingSubscription.renewsAt ISO).
  | 'plan_ending_7d'
  | 'plan_ending_1d'
  // A lapsed owner moved to the free plan (CLAUDE.md §15.2);
  // one per owner, 20-day cooldown (src/lib/free-plan-notice.ts).
  | 'free_plan_started'
  // First-week return reminder (CLAUDE.md §19.5, src/lib/week1-return.ts):
  // once per owner who has not opened the panel since their first day.
  | 'week1_return'
  // Weekly staff hours: one per business and week (src/lib/attendance-weekly.ts,
  // claimed with claimOnce before the send).
  | 'attendance_weekly'
  // Retired 2026-11 (CLAUDE.md §21.39) — nothing sends these any more; the
  // literals stay so older LifecycleEmailLog rows remain filterable in the
  // admin log viewer.
  | 'inactive_reactivation'
  | 'first_feedback_celebration'
  | 'qr_no_scans_reminder'
  | 'first_reply_celebration';

export interface AlreadySentParams {
  userId?: string | null;
  restaurantId?: string | null;
  type: LifecycleEmailType;
  /** Days. undefined → lifetime (any prior log skips). */
  cooldownDays?: number;
}

export async function alreadySent(params: AlreadySentParams): Promise<boolean> {
  const where: {
    type: string;
    userId?: string;
    restaurantId?: string;
    sentAt?: { gte: Date };
  } = { type: params.type };
  if (params.userId) where.userId = params.userId;
  if (params.restaurantId) where.restaurantId = params.restaurantId;
  if (typeof params.cooldownDays === 'number') {
    where.sentAt = {
      gte: new Date(Date.now() - params.cooldownDays * 24 * 60 * 60 * 1000),
    };
  }
  const count = await prisma.lifecycleEmailLog.count({ where });
  return count > 0;
}

export interface RecordSentParams {
  userId?: string | null;
  restaurantId?: string | null;
  type: LifecycleEmailType;
  metadata?: Record<string, unknown>;
}

export async function recordSent(params: RecordSentParams): Promise<void> {
  try {
    await prisma.lifecycleEmailLog.create({
      data: {
        userId: params.userId ?? null,
        restaurantId: params.restaurantId ?? null,
        type: params.type,
        metadata: (params.metadata as never) ?? undefined,
      },
    });
  } catch (err) {
    // DB write fail loglanır ama caller'a propagate edilmez — idempotency
    // gevşek; log eksik olursa worst case 1 ek mail gönderilir, kullanıcı
    // küçük rahatsızlık yaşayabilir ama akış kırılmaz.
    //
    // Phase 11.32 audit fix: log fail Sentry'e warning olarak gönderilir
    // → operatör fark eder, recurring DB issue varsa root cause çıkar.
    // Mail mantığı değişmez (mail zaten gönderildi, sadece log eksik).
    console.error('[lifecycle] recordSent failed', err);
    Sentry.captureMessage('Lifecycle email log write failed', {
      level: 'warning',
      tags: { type: params.type },
      extra: {
        userId: params.userId ?? null,
        restaurantId: params.restaurantId ?? null,
        error: err instanceof Error ? err.message : String(err),
      },
    });
  }
}

/**
 * Once per occasion, also when two runs overlap: the log row is written
 * BEFORE the send and its id names the occasion (business + week), so the
 * database lets only one run through. After a failed send `releaseClaim`
 * takes the row back and the next run may try again.
 */
export interface OnceKey {
  type: LifecycleEmailType;
  restaurantId: string;
  /** What makes the occasion unique, e.g. the Monday of the week. */
  occasion: string;
}

export function onceId(key: OnceKey): string {
  return `${key.type}:${key.restaurantId}:${key.occasion}`;
}

/** False when this occasion was already claimed. */
export async function claimOnce(key: OnceKey, log: { userId?: string | null; metadata?: Prisma.InputJsonObject } = {}): Promise<boolean> {
  try {
    await prisma.lifecycleEmailLog.create({
      data: { id: onceId(key), type: key.type, restaurantId: key.restaurantId, userId: log.userId ?? null, metadata: log.metadata },
      select: { id: true },
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
    throw err;
  }
}

export async function releaseClaim(key: OnceKey): Promise<void> {
  await prisma.lifecycleEmailLog.deleteMany({ where: { id: onceId(key) } });
}
