// The button of an invitation or a reset link (CLAUDE.md §69). Only this
// uses the link up: mail and chat programs open addresses, they do not tap.
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { acceptStaffLink } from '@/lib/staff-account';
import { openRoute, signedIn } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ token: z.string().max(400), password: z.string().max(200).nullable() }).strict();

const join = openRoute({ name: 'join', perMinute: 20 }, Body, async ({ req, body, tokens }) =>
  signedIn(req, tokens, [await acceptStaffLink({ token: body.token, password: body.password, tokens, userAgent: req.headers.get('user-agent') })]),
);

/**
 * Tapped before the page's script was there (a slow phone on a slow network):
 * the browser sends the form itself and wants a page back, not JSON.
 */
async function joinWithoutScript(req: NextRequest): Promise<NextResponse> {
  const form = await req.formData().catch(() => new FormData());
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const token = text('token');
  const headers = new Headers(req.headers);
  headers.set('content-type', 'application/json');
  headers.delete('content-length');
  const res = await join(new NextRequest(req.url, { method: 'POST', headers, body: JSON.stringify({ token, password: text('password') || null }) }));
  // Refused: the page of the link says why, or shows the button again.
  const next = new NextResponse(null, { status: 303, headers: { Location: res.ok ? '/personel' : `/personel/katil?t=${encodeURIComponent(token)}`, 'Cache-Control': 'private, no-store' } });
  for (const cookie of res.headers.getSetCookie()) next.headers.append('Set-Cookie', cookie);
  return next;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  return req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') ? joinWithoutScript(req) : join(req);
}
