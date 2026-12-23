/**
 * The door of one business (CLAUDE.md §68), shared by the pages and the
 * handlers under /mesai/<slug>. The handlers live here instead of /api so
 * that the remembered-phone cookie (`Path=/mesai/<slug>`) is sent to these
 * addresses and nowhere else.
 */
import { cache } from 'react';
import { headers } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getPanelActorFromRequest, type PanelActor } from '@/lib/auth';
import { hasPanelCookie } from '@/lib/panel-cookie';
import { prisma } from '@/lib/prisma';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { SITE_URL } from '@/lib/site';
import {
  ATTENDANCE_SETTINGS_SELECT,
  AttendanceError,
  canManageAttendance,
  findPhone,
  hasScannedWith,
  loadOwnWeek,
  toSettingsView,
  type AttendanceSettingsView,
  type KnownPhone,
} from '@/lib/attendance-server';
import {
  PHONE_COOKIE_MAX_AGE,
  isDoorKey,
  isScreenCode,
  phoneCookieName,
  phoneCookiePath,
  phoneTokenHash,
  readPhoneToken,
  sameSecret,
} from '@/lib/attendance-door';
import { toDoorPerson, type DoorLocale, type DoorPerson } from '@/lib/attendance-door-view';

export interface Door {
  business: { id: string; slug: string; name: string };
  ownerId: string | null;
  settings: AttendanceSettingsView;
  moduleOn: boolean;
  /** False while the module is off, the business is paused or the owner stopped scans. */
  open: boolean;
}

export const loadDoor = cache(async (slug: string): Promise<Door | null> => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const row = await prisma.restaurant.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      userId: true,
      isActive: true,
      attendanceEnabled: true,
      attendanceSettings: { select: ATTENDANCE_SETTINGS_SELECT },
    },
  });
  if (!row?.attendanceSettings) return null;
  const settings = toSettingsView(row.attendanceSettings);
  return {
    business: { id: row.id, slug: row.slug, name: row.name },
    ownerId: row.userId,
    settings,
    moduleOn: row.attendanceEnabled,
    open: row.isActive && row.attendanceEnabled && settings.isActive,
  };
});

/**
 * What the address the phone opened is worth:
 * `ok` a valid code, `none` no code at all, `old` a printed code that was
 * renewed, `screen` a printed code while the code is on the door screen,
 * `expired` a screen code that has already changed.
 */
export type CodeVerdict = 'ok' | 'none' | 'old' | 'screen' | 'expired';

export function readDoorCode(door: Door, code: { k?: string; t?: string }, now: Date): CodeVerdict {
  const { settings, business } = door;
  // The screen's code works whichever mode is chosen: the owner may try the tablet first.
  if (code.t !== undefined) return isScreenCode(business.id, settings.screenKey, code.t, now) ? 'ok' : 'expired';
  if (code.k === undefined) return 'none';
  if (!isDoorKey(code.k) || !sameSecret(code.k, settings.doorKey)) return 'old';
  return settings.doorMode === 'screen' ? 'screen' : 'ok';
}

/**
 * The owner (or a manager) trying the code with their own phone, signed in to
 * the panel in the same browser. Staff pay nothing for the question: without
 * a panel cookie it ends at once.
 */
export async function findDoorManager(door: Door): Promise<PanelActor | null> {
  const head = await headers();
  if (!hasPanelCookie(head.get('cookie'))) return null;
  const actor = await getPanelActorFromRequest(new NextRequest(`${SITE_URL}/mesai/${door.business.slug}`, { headers: new Headers(head) }));
  return actor && (await canManageAttendance(actor, door.business.id)) ? actor : null;
}

export async function findKnownPhone(door: Door, cookieValue: string | undefined): Promise<KnownPhone | null> {
  const token = readPhoneToken(cookieValue);
  return token ? findPhone(door.business.id, phoneTokenHash(token)) : null;
}

/** The time card of the person whose phone this is; `day` is the working day a scan was just counted for. */
export async function loadDoorPerson(door: Door, phone: KnownPhone, now: Date, locale: DoorLocale, day: string | null = null): Promise<DoorPerson> {
  const { staff } = phone;
  const [week, proven] = await Promise.all([loadOwnWeek(door.settings, staff, now, day), phone.signedIn || hasScannedWith(phone)]);
  return toDoorPerson({ name: staff.name, title: staff.title, ...week, locale, proven });
}

// ─── handlers ─────────────────────────────────────────────────────────────

export function refuse(code: string, status: number, data: Record<string, unknown> = {}, retryAfter?: number): NextResponse {
  return NextResponse.json(
    { error: code, code, ...data },
    { status, headers: { 'Cache-Control': 'no-store', ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) } },
  );
}

/** Same-site, not flooding, a business that takes scans right now. */
export async function openDoorRequest(
  req: NextRequest,
  slug: string,
  bucket: string,
  max: number,
): Promise<{ ok: true; door: Door; ip: string } | { ok: false; response: NextResponse }> {
  if (isCrossSiteRequest(req.headers)) return { ok: false, response: refuse('FORBIDDEN', 403) };
  const ip = getClientIp(req.headers);
  // The whole team shares the café's Wi-Fi address: generous, it only stops floods.
  const limit = await rateLimit(`attendance:${bucket}:${ip}`, max, 60_000);
  if (!limit.allowed) return { ok: false, response: refuse('RATE_LIMIT', 429, {}, limit.retryAfterSeconds) };
  const door = await loadDoor(slug);
  if (!door) return { ok: false, response: refuse('NOT_FOUND', 404) };
  if (!door.open) return { ok: false, response: refuse('CLOSED', 403) };
  return { ok: true, door, ip };
}

export function doorError(err: unknown): NextResponse {
  if (err instanceof AttendanceError) return refuse(err.code, err.status, err.data);
  console.error('[attendance] door request failed', { error: err instanceof Error ? err.name : 'unknown' });
  return refuse('INTERNAL', 500);
}

export function setPhoneCookie(res: NextResponse, req: NextRequest, slug: string, token: string | null): void {
  res.cookies.set(phoneCookieName(slug), token ?? '', {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === 'production' &&
      (req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:'),
    sameSite: 'lax',
    path: phoneCookiePath(slug),
    maxAge: token ? PHONE_COOKIE_MAX_AGE : 0,
  });
}
