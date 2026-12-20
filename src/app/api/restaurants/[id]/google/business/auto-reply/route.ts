import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiErrors } from '@/lib/api-errors';
import { validateBody } from '@/lib/api/validate';
import { rateLimit } from '@/lib/rate-limit';
import { prisma } from '@/lib/prisma';
import { writePanelAuditLog } from '@/lib/audit-log';
import { gateConnectedGoogleReviewRoute, gateGoogleReviewRoute } from '@/lib/google-review-route';
import { getReplyAvailability } from '@/lib/google-business-availability';
import { AUTO_REPLY_SCOPES, readAutoReplyConfig } from '@/lib/google-auto-reply-rules';
import { cancelPendingAutoReplies } from '@/lib/google-auto-reply';
import { enqueueGoogleReviewRefresh } from '@/lib/google-review-showcase';
import { withServerTiming } from '@/lib/server-timing';

export const dynamic = 'force-dynamic';

const CONFIG_SELECT = {
  pulseAiEnabled: true,
  googleAutoReplySince: true,
  googleAutoReplyScope: true,
  googleAutoReplyBy: true,
  googleAutoReplyConfirmedAt: true,
} as const;

const Body = z
  .object({
    enabled: z.boolean(),
    scope: z.enum(AUTO_REPLY_SCOPES),
    // One responsibility confirmation (§45) for every reply sent under this
    // setting. Required when turning it on or changing what it answers.
    confirmResponsibility: z.literal(true).optional(),
  })
  .strict();

async function loadState(id: string) {
  const [row, sent, waiting] = await prisma.$transaction([
    prisma.restaurant.findUnique({ where: { id }, select: CONFIG_SELECT }),
    prisma.googleReview.count({ where: { restaurantId: id, autoReplyStatus: 'sent' } }),
    prisma.googleReview.count({
      where: { restaurantId: id, hasReply: false, autoReplyStatus: { in: ['drafted', 'blocked', 'failed'] } },
    }),
  ]);
  if (!row) return null;
  const config = readAutoReplyConfig(row);
  return {
    enabled: config.enabled,
    since: config.since?.toISOString() ?? null,
    scope: config.scope,
    confirmedAt: config.approvedAt?.toISOString() ?? null,
    pulseAiEnabled: row.pulseAiEnabled,
    sent,
    waiting,
  };
}

/** Google auto-reply setting of one business (CLAUDE.md §54 "Otomatik yanıt"). */
async function handleGET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const gate = await gateGoogleReviewRoute(req, id);
  if (!gate.ok) return gate.response;
  const state = await loadState(id);
  if (!state) return ApiErrors.notFound();
  return NextResponse.json({ autoReply: state }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await gateConnectedGoogleReviewRoute(req, id, { write: true });
  if (!ctx.ok) return ctx.response;
  const isTr = ctx.locale === 'tr';

  const limit = await rateLimit(`google-auto-reply:${ctx.actor.id}:${id}`, 10, 60_000);
  if (!limit.allowed) return ApiErrors.tooManyRequests(undefined, 'RATE_LIMITED', limit.retryAfterSeconds);

  const parsed = validateBody(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { enabled, scope } = parsed.data;

  const row = await prisma.restaurant.findUnique({ where: { id }, select: CONFIG_SELECT });
  if (!row) return ApiErrors.notFound();
  const before = readAutoReplyConfig(row);
  const now = new Date();

  if (enabled) {
    const changes = !before.enabled || before.scope !== scope;
    if (changes && parsed.data.confirmResponsibility !== true) {
      return ApiErrors.badRequest(
        isTr
          ? 'Otomatik yanıtı açmak için gönderilecek yanıtların sorumluluğunu onaylayın.'
          : 'Confirm that you are responsible for the replies before turning auto-reply on.',
        'CONSENT_REQUIRED',
      );
    }
    if (!row.pulseAiEnabled) {
      return ApiErrors.forbidden(
        isTr ? 'Otomatik yanıt Pulse AI modülüyle çalışır.' : 'Auto-reply needs the Pulse AI module.',
        'PULSE_AI_DISABLED',
      );
    }
    if ((await getReplyAvailability(now)) !== 'available') {
      return NextResponse.json(
        {
          error: isTr ? 'Google yanıt özelliği şu an kullanılamıyor.' : 'Google replies are not available right now.',
          code: 'REPLY_UNAVAILABLE',
        },
        { status: 409 },
      );
    }
    if (changes) {
      await prisma.restaurant.update({
        where: { id },
        data: {
          // Only reviews written from now on are answered; turning it on
          // again starts a new window (earlier reviews stay manual).
          googleAutoReplySince: before.enabled && before.since ? before.since : now,
          googleAutoReplyScope: scope,
          googleAutoReplyBy: ctx.actor.id,
          googleAutoReplyConfirmedAt: now,
        },
      });
      // Starts the ~15 min check cadence right away.
      await enqueueGoogleReviewRefresh(id, now).catch(() => undefined);
    }
  } else if (before.enabled) {
    await prisma.restaurant.update({
      where: { id },
      data: { googleAutoReplySince: null, googleAutoReplyScope: scope },
    });
    await cancelPendingAutoReplies(id, now);
  }

  const state = await loadState(id);
  if (!state) return ApiErrors.notFound();
  if (state.enabled !== before.enabled || state.scope !== before.scope) {
    await writePanelAuditLog(ctx.actor, 'owner.google.auto_reply.update', id, {
      before: { enabled: before.enabled, scope: before.scope },
      after: { enabled: state.enabled, scope: state.scope, since: state.since },
      ...(state.enabled ? { confirmedResponsibility: true, confirmedAt: now.toISOString() } : {}),
    });
  }
  return NextResponse.json({ autoReply: state });
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
