// The code the tablet at the door shows now (CLAUDE.md §68): asked again
// each time it changes. Needs the screen key of the business.
import { NextResponse, type NextRequest } from 'next/server';
import { currentScreenCode, isDoorKey, sameSecret } from '@/lib/attendance-door';
import { openDoorRequest, refuse } from '../../../_lib/door';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'screen-code', 60);
  if (!gate.ok) return gate.response;
  const { business, settings } = gate.door;
  const key = req.nextUrl.searchParams.get('k');
  if (!isDoorKey(key) || !sameSecret(key, settings.screenKey)) return refuse('OLD_LINK', 403);
  const now = new Date();
  const { code, changesAt } = currentScreenCode(business.id, settings.screenKey, now);
  return NextResponse.json({ code, leftMs: changesAt - now.getTime(), now: now.getTime() }, { headers: { 'Cache-Control': 'no-store' } });
}
