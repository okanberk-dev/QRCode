/**
 * The server side of the tablet at the door (CLAUDE.md §68), shared by its
 * page and its three handlers.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { blockKey, isBlocked, rateLimit } from '@/lib/rate-limit';
import { clockAt, isStaffCode, shortStaffName } from '@/lib/attendance';
import { findStaffByCode, loadDoorState, type StaffView } from '@/lib/attendance-server';
import { PHONE_COOKIE_MAX_AGE, isDoorKey, sameSecret, screenCookieName, screenCookiePath } from '@/lib/attendance-door';
import { refuse } from '../../_lib/door';

/**
 * Where the tablet has its key: in the cookie, or `sent` with the address or
 * the request, as on the first opening and in a browser that keeps no
 * cookies. Null when neither is the key of this business.
 */
export function whereKeyIs(screenKey: string, cookie: string | undefined, sent: string | undefined): 'cookie' | 'sent' | null {
  const fits = (value: string | undefined) => isDoorKey(value) && sameSecret(value, screenKey);
  return fits(cookie) ? 'cookie' : fits(sent) ? 'sent' : null;
}

export function screenCookie(req: NextRequest, slug: string): string | undefined {
  return req.cookies.get(screenCookieName(slug))?.value;
}

/** Written with every code, so a tablet that never closes the page keeps it for good. */
export function setScreenCookie(res: NextResponse, req: NextRequest, slug: string, screenKey: string): void {
  res.cookies.set(screenCookieName(slug), screenKey, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === 'production' &&
      (req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:'),
    sameSite: 'lax',
    path: screenCookiePath(slug),
    maxAge: PHONE_COOKIE_MAX_AGE,
  });
}

/**
 * The person with this number, or the answer to give instead. One tablet
 * serves everyone: wrong numbers slow it down for a minute, never for the
 * day. Every handler that takes a number counts here, so none of them can be
 * used to try numbers past the others.
 */
export async function findStaffAtScreen(restaurantId: string, code: string): Promise<StaffView | NextResponse> {
  const wrongKey = `attendance:screen-wrong:${restaurantId}`;
  if (isBlocked(wrongKey)) return refuse('TOO_MANY_TRIES', 429);
  const staff = isStaffCode(code) ? await findStaffByCode(restaurantId, code) : null;
  if (staff) return staff;
  const wrong = await rateLimit(wrongKey, 15, 5 * 60_000);
  if (!wrong.allowed) blockKey(wrongKey, 60_000);
  return refuse('WRONG_CODE', 404);
}

/** Other people can see the tablet: a short name, and nothing about past hours. */
export async function whoAtScreen(staff: StaffView) {
  const state = await loadDoorState(staff.id);
  return {
    name: shortStaffName(staff.name),
    state: state.kind === 'in' ? { kind: 'in' as const, since: clockAt(state.since), ask: state.ask } : { kind: 'out' as const },
  };
}
