// The tap on "Giriş yap" / "Çıkış yap" (CLAUDE.md §68). The time is the
// server's; the phone only says who (cookie) and, when the owner asks for
// it, where it is. The position is compared here and only the distance is kept.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { rateLimit } from '@/lib/rate-limit';
import { checkDistance, clockAt } from '@/lib/attendance';
import { recordScan } from '@/lib/attendance-server';
import { isDoorPass, phoneCookieName } from '@/lib/attendance-door';
import { doorError, findKnownPhone, loadDoorPerson, openDoorRequest, refuse } from '../../_lib/door';

export const dynamic = 'force-dynamic';

const Body = z
  .object({
    pass: z.string().max(80),
    intent: z.enum(['in', 'out']),
    /** How the page was opened; only told in the report, worth nothing else. */
    via: z.enum(['qr', 'nfc']),
    lang: z.enum(['tr', 'en']),
    place: z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(10_000_000),
      })
      .strict()
      .nullable(),
    /** The phone was asked but could not find its position (not: refused). */
    placeUnavailable: z.boolean(),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'scan', 240);
  if (!gate.ok) return gate.response;
  const { door } = gate;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { pass, intent, via, lang, place, placeUnavailable } = parsed.data;
  const now = new Date();
  if (!isDoorPass(door.business.id, pass, now)) return refuse('PASS_EXPIRED', 403);

  try {
    const phone = await findKnownPhone(door, req.cookies.get(phoneCookieName(slug))?.value);
    if (!phone) return refuse('UNKNOWN_PHONE', 401);
    const limit = await rateLimit(`attendance:scan-phone:${phone.deviceId}`, 12, 60_000);
    if (!limit.allowed) return refuse('RATE_LIMIT', 429, {}, limit.retryAfterSeconds);

    let distance: number | null = null;
    let unclearPlace = false;
    if (door.settings.geoCheck && door.settings.place) {
      if (place) {
        const verdict = checkDistance(place, door.settings.place, door.settings.radiusMeters);
        if (!verdict.ok && verdict.reason === 'TOO_FAR') return refuse('TOO_FAR', 403, { meters: verdict.meters });
        distance = verdict.ok ? verdict.meters : null;
        unclearPlace = !verdict.ok;
      } else if (placeUnavailable) unclearPlace = true;
      else return refuse('PLACE_REQUIRED', 403);
    }

    const result = await recordScan({
      settings: door.settings,
      staffId: phone.staff.id,
      intent,
      via,
      deviceId: phone.deviceId,
      distance,
      unclearPlace,
      now,
    });
    const person = await loadDoorPerson(door, phone.staff, now, lang);
    return NextResponse.json(
      { kind: result.kind, at: clockAt(result.at), day: result.day, person },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return doorError(err);
  }
}
