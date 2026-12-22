// Number pad on the door screen, step 2: in or out (CLAUDE.md §68).
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { clockAt, isStaffCode, shortStaffName } from '@/lib/attendance';
import { findStaffByCode, recordScan } from '@/lib/attendance-server';
import { isDoorKey, sameSecret } from '@/lib/attendance-door';
import { doorError, openDoorRequest, refuse } from '../../../_lib/door';

export const dynamic = 'force-dynamic';

const Body = z.object({ k: z.string().max(40), code: z.string().trim().max(12), intent: z.enum(['in', 'out']) }).strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'screen-scan', 60);
  if (!gate.ok) return gate.response;
  const { business, settings } = gate.door;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { k, code, intent } = parsed.data;
  if (!isDoorKey(k) || !sameSecret(k, settings.screenKey)) return refuse('OLD_LINK', 403);
  if (!settings.keypad) return refuse('NO_KEYPAD', 403);
  try {
    const staff = isStaffCode(code) ? await findStaffByCode(business.id, code) : null;
    if (!staff) return refuse('WRONG_CODE', 404);
    const result = await recordScan({
      settings,
      staffId: staff.id,
      intent,
      via: 'screen',
      deviceId: null,
      distance: null,
      unclearPlace: false,
    });
    return NextResponse.json(
      { kind: result.kind, at: clockAt(result.at), name: shortStaffName(staff.name) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return doorError(err);
  }
}
