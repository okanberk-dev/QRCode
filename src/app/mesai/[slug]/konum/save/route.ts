// Saves where the door is (CLAUDE.md §68). No panel session needed on the
// phone: the signed link says which business and who asked for it.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { getClientIp, rateLimit } from '@/lib/rate-limit';
import { isCrossSiteRequest } from '@/lib/request-origin';
import { writePanelAuditLog } from '@/lib/audit-log';
import { PLACE_MAX_ACCURACY_M } from '@/lib/attendance';
import { readPlacePass } from '@/lib/attendance-door';
import { mayStillManage } from '@/lib/attendance-gate';
import { saveDoorPlace } from '@/lib/attendance-server';
import { doorError, loadDoor, refuse } from '../../../_lib/door';

export const dynamic = 'force-dynamic';

const Body = z
  .object({
    pass: z.string().max(140),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(PLACE_MAX_ACCURACY_M),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (isCrossSiteRequest(req.headers)) return refuse('FORBIDDEN', 403);
  const limit = await rateLimit(`attendance:place:${getClientIp(req.headers)}`, 20, 60_000);
  if (!limit.allowed) return refuse('RATE_LIMIT', 429, {}, limit.retryAfterSeconds);
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { pass, ...place } = parsed.data;
  // Works while scans are stopped too: the owner may still be setting things up.
  const door = await loadDoor(slug);
  if (!door) return refuse('NOT_FOUND', 404);
  const holder = readPlacePass(door.business.id, pass, new Date());
  if (!holder) return refuse('PASS_EXPIRED', 403);
  if (!door.moduleOn) return refuse('CLOSED', 403);
  try {
    if (!(await mayStillManage(holder, door.business.id))) return refuse('PASS_EXPIRED', 403);
    await saveDoorPlace(door.business.id, place);
    await writePanelAuditLog(holder, 'owner.attendance.place', door.ownerId, {
      restaurantId: door.business.id,
      restaurantName: door.business.name,
      accuracy: Math.round(place.accuracy),
    });
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return doorError(err);
  }
}
