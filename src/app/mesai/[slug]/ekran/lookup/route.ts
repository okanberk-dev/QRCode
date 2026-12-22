// Number pad on the door screen, step 1: who is it, and are they in or out?
// Other people can see the screen, so it answers with a short name and
// nothing about past hours (CLAUDE.md §68).
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { blockKey, isBlocked, rateLimit } from '@/lib/rate-limit';
import { clockAt, isStaffCode, shortStaffName } from '@/lib/attendance';
import { findStaffByCode, loadDoorState } from '@/lib/attendance-server';
import { isDoorKey, sameSecret } from '@/lib/attendance-door';
import { doorError, openDoorRequest, refuse } from '../../../_lib/door';

export const dynamic = 'force-dynamic';

const Body = z.object({ k: z.string().max(40), code: z.string().trim().max(12) }).strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'screen-lookup', 60);
  if (!gate.ok) return gate.response;
  const { business, settings } = gate.door;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  if (!isDoorKey(parsed.data.k) || !sameSecret(parsed.data.k, settings.screenKey)) return refuse('OLD_LINK', 403);
  if (!settings.keypad) return refuse('NO_KEYPAD', 403);

  // One tablet serves everyone: wrong numbers slow it down for a minute, never for the day.
  const wrongKey = `attendance:screen-wrong:${business.id}`;
  if (isBlocked(wrongKey)) return refuse('TOO_MANY_TRIES', 429);
  try {
    const staff = isStaffCode(parsed.data.code) ? await findStaffByCode(business.id, parsed.data.code) : null;
    if (!staff) {
      const wrong = await rateLimit(wrongKey, 15, 5 * 60_000);
      if (!wrong.allowed) blockKey(wrongKey, 60_000);
      return refuse('WRONG_CODE', 404);
    }
    const state = await loadDoorState(staff.id);
    return NextResponse.json(
      {
        name: shortStaffName(staff.name),
        state: state.kind === 'in' ? { kind: 'in', since: clockAt(state.since), ask: state.ask } : { kind: 'out' },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return doorError(err);
  }
}
