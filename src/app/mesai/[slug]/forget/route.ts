// "Bu telefonda beni unut": the phone is forgotten; the records stay.
import { NextResponse, type NextRequest } from 'next/server';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { forgetPhone } from '@/lib/attendance-server';
import { phoneCookieName, phoneTokenHash, readPhoneToken } from '@/lib/attendance-door';
import { doorError, refuse, setPhoneCookie } from '../../_lib/door';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Works while the module is off too: it only removes something.
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return refuse('NOT_FOUND', 404);
  if (isCrossSiteRequest(req.headers)) return refuse('FORBIDDEN', 403);
  const limit = await rateLimit(`attendance:forget:${getClientIp(req.headers)}`, 30, 60_000);
  if (!limit.allowed) return refuse('RATE_LIMIT', 429, {}, limit.retryAfterSeconds);
  try {
    const token = readPhoneToken(req.cookies.get(phoneCookieName(slug))?.value);
    if (token) await forgetPhone(phoneTokenHash(token));
    const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    setPhoneCookie(res, req, slug, null);
    return res;
  } catch (err) {
    return doorError(err);
  }
}
