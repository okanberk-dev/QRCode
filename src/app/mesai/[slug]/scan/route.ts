// The tap on "Giriş yap" / "Çıkış yap" (CLAUDE.md §68). The time is the
// server's; the phone only says who (cookie) and where it is: the printed
// code never changes, so a photo of it must be worth nothing at home. The
// position is compared here and only the distance is kept.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { rateLimit } from '@/lib/rate-limit';
import { checkDistance, clockAt } from '@/lib/attendance';
import { AttendanceError, placeToCheck, recordScan } from '@/lib/attendance-server';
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
    const doorPlace = placeToCheck(door.settings);
    if (doorPlace) {
      if (!place && !placeUnavailable) return refuse('PLACE_REQUIRED', 403);
      const verdict = place ? checkDistance(place, doorPlace, door.settings.radiusMeters) : null;
      if (verdict?.ok) distance = verdict.meters;
      else if (verdict?.reason === 'TOO_FAR') return refuse('TOO_FAR', 403, { meters: verdict.meters });
      else if (door.settings.geoStrict) return refuse(place ? 'PLACE_UNCLEAR' : 'PLACE_UNAVAILABLE', 403);
      else unclearPlace = true;
    }

    const scan = { settings: door.settings, staffId: phone.staff.id, intent, via, deviceId: phone.deviceId, signedIn: phone.signedIn, distance, unclearPlace, now };
    const result = await recordScan(scan).catch((err: unknown) => {
      // Already in, or already out: the tap before was saved and only its
      // answer got lost, or it was made on the tablet. The page shows where
      // the person stands instead of the same button again.
      if (err instanceof AttendanceError && (err.code === 'ALREADY_IN' || err.code === 'NOT_IN')) return err;
      throw err;
    });
    if (result instanceof AttendanceError) {
      return refuse(result.code, result.status, { person: await loadDoorPerson(door, phone, now, lang) });
    }
    const person = await loadDoorPerson(door, phone, now, lang, result.day);
    // Counted before on another phone or the tablet: a phone that only typed the number does not learn when.
    const at = result.repeated && !person.proven ? '' : clockAt(result.at);
    return NextResponse.json({ kind: result.kind, at, day: result.day, person }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return doorError(err);
  }
}
