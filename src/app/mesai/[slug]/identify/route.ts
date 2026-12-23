// First scan on a phone: the staff number says whose phone it is, and an
// httpOnly cookie remembers it (CLAUDE.md §68). Needs a door pass, so
// numbers can only be tried by someone who is holding a fresh code.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { blockKey, isBlocked, rateLimit } from '@/lib/rate-limit';
import { isStaffCode } from '@/lib/attendance';
import { findStaffByCode, isPhoneTokenFree, rememberPhone } from '@/lib/attendance-server';
import { isDoorPass, newPhoneToken, phoneCookieName, phoneTokenHash, readPhoneToken } from '@/lib/attendance-door';
import { doorError, loadDoorPerson, openDoorRequest, refuse, setPhoneCookie } from '../../_lib/door';

export const dynamic = 'force-dynamic';

const Body = z
  .object({ pass: z.string().max(80), code: z.string().trim().max(12), lang: z.enum(['tr', 'en']) })
  .strict();

const WRONG_MAX = 10;
const WRONG_WINDOW_MS = 10 * 60_000;
/** For the whole business, whatever the address: phones that are known already are not affected. */
const WRONG_MAX_ALL = 60;
const WRONG_WINDOW_ALL_MS = 60 * 60_000;

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'identify', 60);
  if (!gate.ok) return gate.response;
  const { door, ip } = gate;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { pass, code, lang } = parsed.data;
  const now = new Date();
  if (!isDoorPass(door.business.id, pass, now)) return refuse('PASS_EXPIRED', 403);

  const wrongKey = `attendance:wrong:${door.business.id}:${ip}`;
  const wrongAllKey = `attendance:wrong:${door.business.id}`;
  if (isBlocked(wrongKey) || isBlocked(wrongAllKey)) return refuse('TOO_MANY_TRIES', 429);
  try {
    const staff = isStaffCode(code) ? await findStaffByCode(door.business.id, code) : null;
    if (!staff) {
      const [wrong, wrongAll] = await Promise.all([
        rateLimit(wrongKey, WRONG_MAX, WRONG_WINDOW_MS),
        rateLimit(wrongAllKey, WRONG_MAX_ALL, WRONG_WINDOW_ALL_MS),
      ]);
      if (!wrong.allowed) blockKey(wrongKey, WRONG_WINDOW_MS);
      if (!wrongAll.allowed) blockKey(wrongAllKey, WRONG_WINDOW_MS);
      return refuse('WRONG_CODE', 404);
    }
    // A phone that changes hands keeps its token, so the report can tell. A
    // token copied here from another business stays there.
    const known = readPhoneToken(req.cookies.get(phoneCookieName(slug))?.value);
    const token = known && (await isPhoneTokenFree(door.business.id, phoneTokenHash(known))) ? known : newPhoneToken();
    const deviceId = await rememberPhone(door.business.id, staff.id, phoneTokenHash(token));
    const person = await loadDoorPerson(door, { deviceId, staff }, now, lang);
    const res = NextResponse.json({ person }, { headers: { 'Cache-Control': 'no-store' } });
    setPhoneCookie(res, req, slug, token);
    return res;
  } catch (err) {
    return doorError(err);
  }
}
