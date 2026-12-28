/**
 * One visit of /r/[slug] is one feedback row. The first tap on a star saves
 * the rating on its own; writing a note or opening the review page completes
 * that same row instead of adding another. The answer to the first save
 * carries a signed key, so only the phone that gave the rating can complete
 * it. Server only, no database.
 */
import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';

/** Request header of the key: read before the body, so limits stay first. */
export const FEEDBACK_RESUME_HEADER = 'x-feedback-resume';

/** Long enough to write a review on another site and come back. */
const LASTS_MS = 2 * 60 * 60_000;

function sign(id: string, expiresAt: number): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not set');
  const key = Buffer.from(hkdfSync('sha256', secret, 'buaze-feedback', 'resume-v1', 32));
  return createHmac('sha256', key).update(`${id}:${expiresAt}`).digest('base64url').slice(0, 32);
}

/** Null when the key cannot be signed: the visit then saves separate rows. */
export function issueFeedbackResumeKey(id: string, now = Date.now()): string | null {
  try {
    const expiresAt = now + LASTS_MS;
    return `${expiresAt.toString(36)}.${id}.${sign(id, expiresAt)}`;
  } catch {
    return null;
  }
}

/** The feedback id a key belongs to, or null (not ours, altered, expired). */
export function readFeedbackResumeKey(value: string | null | undefined, now = Date.now()): string | null {
  const m = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{8,40})\.([A-Za-z0-9_-]{32})$/.exec(value ?? '');
  if (!m) return null;
  const expiresAt = parseInt(m[1], 36);
  try {
    if (!timingSafeEqual(Buffer.from(sign(m[2], expiresAt)), Buffer.from(m[3]))) return null;
  } catch {
    return null;
  }
  return now < expiresAt ? m[2] : null;
}
