// The code the tablet at the door shows now (CLAUDE.md §68): asked again each
// time it changes. The answer puts the key of the screen in a cookie and says
// whether the browser sent that cookie back; from then on the tablet can
// forget the key and take it out of its address bar.
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { currentScreenCode } from '@/lib/attendance-door';
import { openDoorRequest, refuse } from '../../../_lib/door';
import { screenCookie, setScreenCookie, whereKeyIs } from '../screen-door';

export const dynamic = 'force-dynamic';

const Body = z.object({ k: z.string().max(40).optional() }).strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'screen-code', 60);
  if (!gate.ok) return gate.response;
  const { business, settings } = gate.door;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const where = whereKeyIs(settings.screenKey, screenCookie(req, slug), parsed.data.k);
  if (!where) return refuse('OLD_LINK', 403);
  const now = new Date();
  const { code, changesAt } = currentScreenCode(business.id, settings.screenKey, now);
  const res = NextResponse.json(
    { code, leftMs: changesAt - now.getTime(), now: now.getTime(), keypad: settings.keypad, kept: where === 'cookie' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
  setScreenCookie(res, req, slug, settings.screenKey);
  return res;
}
