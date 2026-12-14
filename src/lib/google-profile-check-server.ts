// Server guards of the public profile check routes (/api/public/google-profile/*).
//
// Every request costs a billed Places call, so before any Google call:
//   1. cross-site POSTs are refused (a hostile page could otherwise spend the budget);
//   2. reCAPTCHA (monitor mode until RECAPTCHA_ENFORCE, like the other public forms);
//   3. per-IP limits: 8 per 10 minutes, 30 per day (soft, Redis with memory fallback);
//   4. the route then reserves the public and global Postgres counters (fail-closed).
// The query text and the IP are never logged (CLAUDE.md §37.7).

import { NextRequest, NextResponse } from 'next/server';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { verifyRecaptchaToken } from '@/lib/recaptcha';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import type { ProfileCheckLocale } from '@/lib/google-profile-check';

export type ProfileCheckErrorCode =
  | 'FORBIDDEN'
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'BUSY'
  | 'NOT_CONFIGURED'
  | 'NOT_FOUND'
  | 'UPSTREAM'
  | 'BOT';

const MESSAGES: Record<ProfileCheckErrorCode, Record<ProfileCheckLocale, string>> = {
  FORBIDDEN: { tr: 'İstek reddedildi.', en: 'Request refused.' },
  BAD_REQUEST: { tr: 'Geçersiz istek.', en: 'Invalid request.' },
  RATE_LIMITED: {
    tr: 'Çok fazla deneme yaptınız. Biraz sonra tekrar deneyin.',
    en: 'Too many attempts. Please try again a little later.',
  },
  BUSY: {
    tr: 'Ücretsiz analiz bugün için yoğun. Yarın tekrar deneyin ya da ücretsiz hesap açın.',
    en: 'The free check is busy today. Try again tomorrow or open a free account.',
  },
  NOT_CONFIGURED: { tr: 'Analiz şu an kullanılamıyor.', en: 'The check is not available right now.' },
  NOT_FOUND: { tr: 'Bu işletme Google’da bulunamadı.', en: 'This business was not found on Google.' },
  UPSTREAM: {
    tr: 'Google şu an yanıt vermiyor. Birazdan tekrar deneyin.',
    en: 'Google is not answering right now. Please try again shortly.',
  },
  BOT: { tr: 'Güvenlik kontrolü geçilemedi.', en: 'The security check failed.' },
};

export function profileCheckError(
  status: number,
  code: ProfileCheckErrorCode,
  locale: ProfileCheckLocale,
  headers?: Record<string, string>,
): NextResponse {
  return NextResponse.json(
    { error: MESSAGES[code][locale === 'en' ? 'en' : 'tr'], code },
    { status, headers: { 'Cache-Control': 'private, no-store', ...headers } },
  );
}

export const PROFILE_CHECK_IP_BURST = { max: 8, windowMs: 10 * 60_000 } as const;
export const PROFILE_CHECK_IP_DAILY = { max: 30, windowMs: 24 * 60 * 60_000 } as const;

/**
 * Cross-site, reCAPTCHA and per-IP gates shared by both routes. Returns a
 * response to send, or null to continue. `kind` keeps the search and check
 * counters apart (a visitor searches, then opens one result).
 */
export async function guardProfileCheckRequest(
  req: NextRequest,
  kind: 'search' | 'check',
  recaptchaToken: unknown,
  locale: ProfileCheckLocale,
): Promise<NextResponse | null> {
  if (isCrossSiteRequest(req.headers)) return profileCheckError(403, 'FORBIDDEN', locale);

  const ip = getClientIp(req.headers) || 'unknown';
  const burst = await rateLimit(`gpc:${kind}:ip:${ip}`, PROFILE_CHECK_IP_BURST.max, PROFILE_CHECK_IP_BURST.windowMs);
  const daily = await rateLimit(`gpc:${kind}:day:${ip}`, PROFILE_CHECK_IP_DAILY.max, PROFILE_CHECK_IP_DAILY.windowMs);
  if (!burst.allowed || !daily.allowed) {
    const retry = Math.max(burst.allowed ? 0 : burst.retryAfterSeconds, daily.allowed ? 0 : daily.retryAfterSeconds);
    return profileCheckError(429, 'RATE_LIMITED', locale, { 'Retry-After': String(Math.max(1, retry)) });
  }

  const captcha = await verifyRecaptchaToken(req, recaptchaToken, `google_profile_${kind}`, locale);
  if (!captcha.ok) return profileCheckError(captcha.status === 429 ? 429 : 403, 'BOT', locale);

  return null;
}
