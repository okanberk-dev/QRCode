import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { issueFeedbackResumeKey, readFeedbackResumeKey } from '../src/lib/feedback-resume';

// One visit of /r/[slug] is one feedback row: the first tap saves the rating,
// the note or the opened review page completes it (CLAUDE.md §58).

process.env.JWT_SECRET ??= 'test-secret-for-feedback-resume-0123456789';

const ID = 'cmqk3w7x90000abcd1234efgh';
const HOUR = 60 * 60_000;

test('the key opens its own rating for two hours', () => {
  const now = Date.UTC(2026, 11, 28, 12);
  const key = issueFeedbackResumeKey(ID, now);
  assert.equal(readFeedbackResumeKey(key, now), ID);
  assert.equal(readFeedbackResumeKey(key, now + 2 * HOUR - 1), ID);
  assert.equal(readFeedbackResumeKey(key, now + 2 * HOUR), null);
});

test('an altered key, another id or a longer life is refused', () => {
  const now = Date.now();
  const [until, id, signature] = issueFeedbackResumeKey(ID, now)!.split('.');
  const later = (parseInt(until, 36) + HOUR).toString(36);
  assert.equal(readFeedbackResumeKey(`${until}.${id.replace('c', 'd')}.${signature}`, now), null);
  assert.equal(readFeedbackResumeKey(`${later}.${id}.${signature}`, now), null);
  assert.equal(readFeedbackResumeKey(`${until}.${id}.${'A'.repeat(32)}`, now), null);
  for (const junk of ['', 'x', 'a.b.c', null, undefined]) assert.equal(readFeedbackResumeKey(junk, now), null);
});

// Google forbids asking only happy customers for a review ("review gating").
// The screen after the stars may not depend on them (CLAUDE.md §51 D1).
test('the review page never opens on its own and never depends on the stars', () => {
  const page = readFileSync('src/app/r/[slug]/ReviewClient.tsx', 'utf8');
  assert.doesNotMatch(page, /window\.location\.(href\s*=|assign|replace)|redirectMinRating/);
  // Which star is filled, and the private WhatsApp button: nothing else.
  assert.deepEqual(page.match(/\brating\s*(?:[<>]=?|[=!]==)\s*[\w.]+/g), ['rating === s', 'rating > LOW_RATING_MAX']);
});
