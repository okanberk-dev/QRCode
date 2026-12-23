/**
 * The server side of the tablet at the door (CLAUDE.md §68), shared by its
 * page and its three handlers.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { clockAt, shortStaffName } from '@/lib/attendance';
import { loadDoorState, type AttendanceSettingsView, type StaffView } from '@/lib/attendance-server';
import { PHONE_COOKIE_MAX_AGE, isDoorKey, sameSecret, screenCookieName, screenCookiePath } from '@/lib/attendance-door';
import { refuse } from '../../_lib/door';
import { findByNumber } from '../../_lib/find-by-number';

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
 * serves everyone: wrong numbers slow it down for a minute, many of them for
 * ten, never for the day. Every handler that takes a number counts here, so
 * none of them can be used to try numbers past the others.
 */
export async function findStaffAtScreen(restaurantId: string, code: string): Promise<StaffView | NextResponse> {
  const staff = await findByNumber(restaurantId, code, [
    { key: `attendance:screen-wrong:${restaurantId}`, max: 15, windowMs: 5 * 60_000, blockMs: 60_000 },
    { key: `attendance:screen-wrong-hour:${restaurantId}`, max: 60, windowMs: 60 * 60_000, blockMs: 10 * 60_000 },
  ]);
  if (staff === 'TOO_MANY_TRIES') return refuse(staff, 429);
  return staff === 'WRONG_CODE' ? refuse(staff, 404) : staff;
}

/** Other people can see the tablet: a short name, and nothing about past hours. */
export async function whoAtScreen(settings: AttendanceSettingsView, staff: StaffView) {
  const state = await loadDoorState(settings, staff);
  return {
    name: shortStaffName(staff.name),
    state: state.kind === 'in' ? { kind: 'in' as const, since: clockAt(state.since), ask: state.ask } : { kind: 'out' as const },
  };
}
