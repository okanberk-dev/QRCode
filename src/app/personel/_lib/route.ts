/**
 * The frame of every handler under /personel/api (CLAUDE.md §69): same site
 * only, a request budget, who is signed in, one shape of answer. Server only.
 */
import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { PHONE_COOKIE_MAX_AGE, phoneCookieName, phoneCookiePath } from '@/lib/attendance-door';
import { AttendanceError } from '@/lib/attendance-server';
import { StaffAccountError, loadStaffSessions, readStaffTokens, tokensAfter, writeStaffTokens, type OpenedPhone, type StaffSession } from '@/lib/staff-account';
import { StaffRequestError } from '@/lib/staff-requests';
import { STAFF_COOKIE, STAFF_LANG_COOKIE, STAFF_PATH } from './staff';

export class StaffInputError extends Error {
  constructor(
    readonly code: string,
    readonly status = 400,
    readonly retryAfter: number | null = null,
  ) {
    super(code);
    this.name = 'StaffInputError';
  }
}

export interface StaffCall<B> {
  req: NextRequest;
  body: B;
  /** The tokens this phone sent, checked or not. */
  tokens: string[];
  ip: string;
}

export interface SignedInCall<B> extends StaffCall<B> {
  /** Everybody signed in on this phone; `me` is the one whose panel is open. */
  sessions: StaffSession[];
  me: StaffSession;
}

const refuse = (code: string, status: number, data: Record<string, unknown> = {}, retryAfter: number | null = null): NextResponse =>
  NextResponse.json({ error: code, code, ...data }, { status, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : {} });

function failure(err: unknown): NextResponse {
  if (err instanceof AttendanceError || err instanceof StaffAccountError) return refuse(err.code, err.status, err.data);
  if (err instanceof StaffRequestError) return refuse(err.code, err.status);
  if (err instanceof StaffInputError) return refuse(err.code, err.status, {}, err.retryAfter);
  console.error('[staff] request failed', { error: err instanceof Error ? err.name : 'unknown' });
  return refuse('INTERNAL', 500);
}

/** Counts first and asks later: tries sent at the same moment cannot slip past a limit. */
export async function spend(key: string, max: number, windowMs: number): Promise<void> {
  const limit = await rateLimit(`staff-panel:${key}`, max, windowMs);
  if (!limit.allowed) throw new StaffInputError('RATE_LIMIT', 429, limit.retryAfterSeconds);
}

type Answer = NextResponse | Record<string, unknown> | void;

const toResponse = (answer: Answer): NextResponse => (answer instanceof NextResponse ? answer : NextResponse.json(answer ?? { ok: true }));

async function open<B>(req: NextRequest, name: string, perMinute: number, schema: ZodType<B>): Promise<StaffCall<B> | NextResponse> {
  if (isCrossSiteRequest(req.headers)) return refuse('FORBIDDEN', 403);
  const ip = getClientIp(req.headers);
  // The whole team shares the café's Wi-Fi address: generous, it only stops floods.
  await spend(`${name}:${ip}`, perMinute, 60_000);
  const parsed = validateBody<B>(schema, await req.json().catch(() => null));
  if (!parsed.ok) return refuse('INVALID', 400);
  return { req, body: parsed.data, tokens: readStaffTokens(req.cookies.get(STAFF_COOKIE)?.value), ip };
}

const closed = (res: NextResponse): NextResponse => {
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
};

/** Before somebody is signed in: sign in, use a link, ask for a new password. */
export function openRoute<B>(options: { name: string; perMinute: number }, schema: ZodType<B>, run: (call: StaffCall<B>) => Promise<Answer>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      const call = await open(req, options.name, options.perMinute, schema);
      return closed(call instanceof NextResponse ? call : toResponse(await run(call)));
    } catch (err) {
      return closed(failure(err));
    }
  };
}

/** For somebody who is signed in. Every use keeps the phone signed in for longer. */
export function staffRoute<B>(options: { name: string; perMinute: number }, schema: ZodType<B>, run: (call: SignedInCall<B>) => Promise<Answer>) {
  return async (req: NextRequest): Promise<NextResponse> => {
    try {
      const call = await open(req, options.name, options.perMinute, schema);
      if (call instanceof NextResponse) return closed(call);
      const sessions = await loadStaffSessions(call.tokens);
      if (sessions.length === 0) return closed(refuse('SIGNED_OUT', 401));
      const res = toResponse(await run({ ...call, sessions, me: sessions[0] }));
      if (!res.cookies.get(STAFF_COOKIE)) setStaffTokens(res, req, sessions.map((session) => session.token));
      return closed(res);
    } catch (err) {
      return closed(failure(err));
    }
  };
}

// ─── cookies ──────────────────────────────────────────────────────────────

const isSecure = (req: NextRequest): boolean =>
  process.env.NODE_ENV === 'production' && (req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:');

export function setStaffTokens(res: NextResponse, req: NextRequest, tokens: readonly string[]): void {
  res.cookies.set(STAFF_COOKIE, writeStaffTokens(tokens), {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: 'lax',
    path: STAFF_PATH,
    maxAge: tokens.length > 0 ? PHONE_COOKIE_MAX_AGE : 0,
  });
}

/** The same phone at the door of that business: no number to type there any more. */
function setDoorPhone(res: NextResponse, req: NextRequest, slug: string, token: string | null): void {
  res.cookies.set(phoneCookieName(slug), token ?? '', {
    httpOnly: true,
    secure: isSecure(req),
    sameSite: 'lax',
    path: phoneCookiePath(slug),
    maxAge: token ? PHONE_COOKIE_MAX_AGE : 0,
  });
}

/** Signed in: the panel and the door both know this phone now. */
export function signedIn(req: NextRequest, tokens: readonly string[], opened: readonly OpenedPhone[]): NextResponse {
  const res = NextResponse.json({ ok: true });
  setStaffTokens(res, req, tokensAfter(tokens, opened));
  for (const phone of opened) setDoorPhone(res, req, phone.slug, phone.token);
  return res;
}

export function signedOut(req: NextRequest, left: readonly StaffSession[], closedSessions: readonly StaffSession[]): NextResponse {
  const res = NextResponse.json({ ok: true, left: left.length });
  setStaffTokens(res, req, left.map((session) => session.token));
  for (const session of closedSessions) setDoorPhone(res, req, session.restaurant.slug, null);
  return res;
}

export function setStaffLanguage(res: NextResponse, req: NextRequest, lang: 'tr' | 'en'): void {
  res.cookies.set(STAFF_LANG_COOKIE, lang, { secure: isSecure(req), sameSite: 'lax', path: STAFF_PATH, maxAge: PHONE_COOKIE_MAX_AGE });
}
