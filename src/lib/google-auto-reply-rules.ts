/**
 * Google auto-reply rules (CLAUDE.md §54 "Otomatik yanıt"). Pure: no Prisma,
 * no network, safe for client bundles. The database side lives in
 * google-auto-reply.ts.
 *
 *  - Only reviews written after the owner turned auto-reply on are answered
 *    (`createTime >= since`); earlier reviews stay manual.
 *  - Scope 'positive': 4–5★ are sent, 1–3★ get a draft that waits for the
 *    owner. Scope 'all': 1–3★ are sent too, under the standing approval the
 *    owner gave when choosing it.
 *  - A reply is sent only when it is written for THIS review: an AI draft, or
 *    the short thank-you for a 4–5★ review without text. When the AI is not
 *    available the generic template becomes a draft instead.
 */
import { needsReplyApproval, type ReplyApproval } from '@/lib/reply-approval';

export const AUTO_REPLY_SCOPES = ['positive', 'all'] as const;
export type AutoReplyScope = (typeof AUTO_REPLY_SCOPES)[number];

/** With auto-reply on, the refresh queue looks for new reviews this often. */
export const AUTO_REPLY_REFRESH_MS = 14 * 60_000;
/** A row left in `processing` by a crashed run is released after this. */
export const AUTO_REPLY_STUCK_MS = 15 * 60_000;
/** Reviews handled per business per run. */
export const AUTO_REPLY_BATCH = 20;

export type AutoReplyStatus = 'processing' | 'queued' | 'sent' | 'drafted' | 'blocked' | 'failed' | 'skipped';

export interface AutoReplyConfig {
  enabled: boolean;
  since: Date | null;
  scope: AutoReplyScope;
  approvedBy: string | null;
  approvedAt: Date | null;
}

export function coerceAutoReplyScope(value: unknown): AutoReplyScope {
  return value === 'all' ? 'all' : 'positive';
}

export function readAutoReplyConfig(row: {
  googleAutoReplySince: Date | null;
  googleAutoReplyScope: string | null;
  googleAutoReplyBy: string | null;
  googleAutoReplyConfirmedAt: Date | null;
}): AutoReplyConfig {
  const since = row.googleAutoReplySince instanceof Date && !Number.isNaN(row.googleAutoReplySince.getTime())
    ? row.googleAutoReplySince
    : null;
  return {
    enabled: since !== null,
    since,
    scope: coerceAutoReplyScope(row.googleAutoReplyScope),
    approvedBy: row.googleAutoReplyBy ?? null,
    approvedAt: row.googleAutoReplyConfirmedAt ?? null,
  };
}

/** Written after auto-reply was turned on and not answered yet. */
export function isAutoReplyCandidate(
  review: { createTime: Date | null; hasReply: boolean },
  since: Date | null,
): boolean {
  if (!since || review.hasReply || !review.createTime) return false;
  return review.createTime.getTime() >= since.getTime();
}

export type AutoReplyPlan =
  | { action: 'send' }
  | { action: 'draft'; code: 'NEEDS_APPROVAL' | 'AI_UNAVAILABLE' };

export function planAutoReply(input: {
  rating: number | null;
  hasText: boolean;
  draftSource: 'ai' | 'template';
  scope: AutoReplyScope;
}): AutoReplyPlan {
  const low = needsReplyApproval(input.rating);
  // A text review (or any low rating) needs a reply written for it; the
  // generic template is only good enough for a 4–5★ review without text.
  const needsAi = input.hasText || low;
  if (needsAi && input.draftSource !== 'ai') return { action: 'draft', code: 'AI_UNAVAILABLE' };
  if (low && input.scope !== 'all') return { action: 'draft', code: 'NEEDS_APPROVAL' };
  return { action: 'send' };
}

/**
 * The approval a 1–3★ auto reply carries: who chose "all ratings" and when.
 * Null unless auto-reply is on with scope 'all'.
 */
export function autoReplyApproval(config: AutoReplyConfig): ReplyApproval | null {
  if (!config.enabled || config.scope !== 'all') return null;
  if (!config.approvedBy || !config.approvedAt) return null;
  return { actorId: config.approvedBy, approvedAt: config.approvedAt };
}

/** Owner copy for a review card's auto-reply state. */
export function autoReplyStatusLabel(
  status: string | null | undefined,
  code: string | null | undefined,
  locale: 'tr' | 'en',
): string | null {
  const tr = locale === 'tr';
  switch (status) {
    case 'sent':
      return tr ? 'Otomatik yanıtlandı' : 'Auto-replied';
    case 'queued':
    case 'processing':
      return tr ? 'Otomatik yanıt gönderiliyor' : 'Auto reply sending';
    case 'drafted':
      return code === 'AI_UNAVAILABLE'
        ? tr ? 'Otomatik gönderilmedi: taslağı kontrol edin' : 'Not sent automatically: check the draft'
        : tr ? 'AI taslağı onayınızı bekliyor' : 'AI draft waits for your approval';
    case 'blocked':
      return tr ? 'Otomatik gönderilmedi: taslakta düzeltilecek ifade var' : 'Not sent automatically: the draft needs an edit';
    case 'failed':
      return tr ? 'Otomatik gönderilemedi: elle gönderin' : 'Auto reply failed: send it yourself';
    default:
      return null;
  }
}
