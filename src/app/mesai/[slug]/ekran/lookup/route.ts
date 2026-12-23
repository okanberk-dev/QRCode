// Number pad on the door screen, step 1: who is it, and are they in or out?
// (CLAUDE.md §68)
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { validateBody } from '@/lib/api/validate';
import { doorError, openDoorRequest, refuse } from '../../../_lib/door';
import { findStaffAtScreen, screenCookie, whereKeyIs, whoAtScreen } from '../screen-door';

export const dynamic = 'force-dynamic';

const Body = z.object({ k: z.string().max(40).optional(), code: z.string().trim().max(12) }).strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const gate = await openDoorRequest(req, slug, 'screen-lookup', 60);
  if (!gate.ok) return gate.response;
  const { business, settings } = gate.door;
  const parsed = validateBody<z.infer<typeof Body>>(Body, await req.json().catch(() => null));
  if (!parsed.ok) return parsed.response;
  const { k, code } = parsed.data;
  if (!whereKeyIs(settings.screenKey, screenCookie(req, slug), k)) return refuse('OLD_LINK', 403);
  if (!settings.keypad) return refuse('NO_KEYPAD', 403);
  try {
    const staff = await findStaffAtScreen(business.id, code);
    if (staff instanceof NextResponse) return staff;
    return NextResponse.json(await whoAtScreen(settings, staff), { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return doorError(err);
  }
}
