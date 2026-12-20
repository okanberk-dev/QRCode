import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  autoReplyApproval,
  autoReplyStatusLabel,
  coerceAutoReplyScope,
  isAutoReplyCandidate,
  planAutoReply,
  readAutoReplyConfig,
} from '../src/lib/google-auto-reply-rules';
import { isReplyApproved } from '../src/lib/reply-approval';

const since = new Date('2026-12-20T10:00:00Z');
const on = (scope: string | null, by: string | null = 'user_1', at: Date | null = since) =>
  readAutoReplyConfig({
    googleAutoReplySince: since,
    googleAutoReplyScope: scope,
    googleAutoReplyBy: by,
    googleAutoReplyConfirmedAt: at,
  });

test('config: NULL since means off; unknown scope falls back to positive', () => {
  const off = readAutoReplyConfig({
    googleAutoReplySince: null,
    googleAutoReplyScope: 'all',
    googleAutoReplyBy: 'u',
    googleAutoReplyConfirmedAt: since,
  });
  assert.equal(off.enabled, false);
  assert.equal(on('weird').scope, 'positive');
  assert.equal(on('all').scope, 'all');
  assert.equal(coerceAutoReplyScope(undefined), 'positive');
  assert.equal(
    readAutoReplyConfig({
      googleAutoReplySince: new Date('nope'),
      googleAutoReplyScope: 'all',
      googleAutoReplyBy: 'u',
      googleAutoReplyConfirmedAt: since,
    }).enabled,
    false,
  );
});

test('candidate: only reviews written after auto-reply was turned on, without a reply', () => {
  const after = new Date('2026-12-20T10:00:01Z');
  const before = new Date('2026-12-20T09:59:59Z');
  assert.equal(isAutoReplyCandidate({ createTime: after, hasReply: false }, since), true);
  assert.equal(isAutoReplyCandidate({ createTime: since, hasReply: false }, since), true);
  assert.equal(isAutoReplyCandidate({ createTime: before, hasReply: false }, since), false);
  assert.equal(isAutoReplyCandidate({ createTime: after, hasReply: true }, since), false);
  assert.equal(isAutoReplyCandidate({ createTime: null, hasReply: false }, since), false);
  assert.equal(isAutoReplyCandidate({ createTime: after, hasReply: false }, null), false);
});

test('plan: 4–5★ with an AI reply is sent', () => {
  for (const rating of [4, 5]) {
    assert.deepEqual(planAutoReply({ rating, hasText: true, draftSource: 'ai', scope: 'positive' }), { action: 'send' });
  }
});

test('plan: 4–5★ without text is sent with the short thank-you template', () => {
  assert.deepEqual(planAutoReply({ rating: 5, hasText: false, draftSource: 'template', scope: 'positive' }), {
    action: 'send',
  });
});

test('plan: a text review never gets the generic template automatically', () => {
  assert.deepEqual(planAutoReply({ rating: 5, hasText: true, draftSource: 'template', scope: 'all' }), {
    action: 'draft',
    code: 'AI_UNAVAILABLE',
  });
  assert.deepEqual(planAutoReply({ rating: 2, hasText: false, draftSource: 'template', scope: 'all' }), {
    action: 'draft',
    code: 'AI_UNAVAILABLE',
  });
});

test('plan: 1–3★ waits for approval with scope positive, is sent with scope all', () => {
  for (const rating of [1, 2, 3, null]) {
    assert.deepEqual(planAutoReply({ rating, hasText: true, draftSource: 'ai', scope: 'positive' }), {
      action: 'draft',
      code: 'NEEDS_APPROVAL',
    });
    assert.deepEqual(planAutoReply({ rating, hasText: true, draftSource: 'ai', scope: 'all' }), { action: 'send' });
  }
});

test('approval: only scope all carries the standing approval, and it passes the 1–3★ gate', () => {
  assert.equal(autoReplyApproval(on('positive')), null);
  assert.equal(autoReplyApproval(on('all', null)), null);
  assert.equal(autoReplyApproval(on('all', 'user_1', null)), null);
  const approval = autoReplyApproval(on('all'));
  assert.deepEqual(approval, { actorId: 'user_1', approvedAt: since });
  assert.equal(isReplyApproved({ rating: 2, approval }), true);
  assert.equal(isReplyApproved({ rating: 2, approval: autoReplyApproval(on('positive')) }), false);
  const off = readAutoReplyConfig({
    googleAutoReplySince: null,
    googleAutoReplyScope: 'all',
    googleAutoReplyBy: 'user_1',
    googleAutoReplyConfirmedAt: since,
  });
  assert.equal(autoReplyApproval(off), null);
});

test('labels: every waiting state explains itself; skipped and unknown say nothing', () => {
  assert.equal(autoReplyStatusLabel('sent', null, 'tr'), 'Otomatik yanıtlandı');
  assert.match(autoReplyStatusLabel('drafted', 'NEEDS_APPROVAL', 'tr') ?? '', /onayınızı bekliyor/);
  assert.match(autoReplyStatusLabel('drafted', 'AI_UNAVAILABLE', 'tr') ?? '', /taslağı kontrol/);
  assert.match(autoReplyStatusLabel('blocked', 'CONTENT_BLOCKED', 'en') ?? '', /needs an edit/);
  assert.match(autoReplyStatusLabel('failed', 'GOOGLE_ERROR', 'tr') ?? '', /elle gönderin/);
  assert.equal(autoReplyStatusLabel('skipped', 'MANUAL', 'tr'), null);
  assert.equal(autoReplyStatusLabel(null, null, 'tr'), null);
});

// ─── wiring guards (source checks) ────────────────────────────────────────

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('wiring: disconnecting Google turns auto-reply off', () => {
  const src = read('src/lib/google-review-showcase.ts');
  const body = src.slice(src.indexOf('export async function deleteGoogleReviewDataForOwner'));
  assert.match(body, /googleAutoReplySince: null/);
});

test('wiring: picking another location turns auto-reply off', () => {
  const src = read('src/app/api/restaurants/[id]/google/business/locations/select/route.ts');
  assert.match(src, /previousLocation !== location\.locationName && \{ googleAutoReplySince: null \}/);
});

test('wiring: the claim only takes unanswered reviews written since the setting', () => {
  const src = read('src/lib/google-auto-reply.ts');
  assert.match(src, /"auto_reply_status" IS NULL/);
  assert.match(src, /"has_reply" = false/);
  assert.match(src, /"create_time" >= \$\{config\.since\}/);
  assert.match(src, /FOR UPDATE SKIP LOCKED/);
});

test('wiring: auto sends re-check the live setting and use the standing approval', () => {
  const src = read('src/lib/google-reply-jobs.ts');
  assert.match(src, /AUTO_REPLY_OFF/);
  assert.match(src, /approval = autoReplyApproval\(config\)/);
  assert.match(src, /owner\.google\.review\.auto_reply_sent/);
});

test('wiring: a person answering a review stops auto-reply for it', () => {
  const src = read('src/lib/google-review-sync.ts');
  assert.match(src, /autoReplyCode: 'MANUAL'/);
});

test('wiring: the bulk-reply banner ignores auto jobs', () => {
  const src = read('src/lib/google-inbox-page.ts');
  assert.match(src, /kind: 'bulk', status: \{ in: \['running', 'paused'\] \}/);
});
