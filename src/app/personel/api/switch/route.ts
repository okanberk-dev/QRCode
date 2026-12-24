// Opens another workplace this phone is signed in to.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { StaffInputError, setStaffTokens, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ slug: z.string().max(80) }).strict();

export const POST = staffRoute({ name: 'switch', perMinute: 60 }, Body, async ({ req, body, sessions }) => {
  const next = sessions.find((session) => session.restaurant.slug === body.slug);
  if (!next) throw new StaffInputError('SIGNED_OUT', 401);
  const res = NextResponse.json({ ok: true });
  setStaffTokens(res, req, [next, ...sessions.filter((session) => session !== next)].map((session) => session.token));
  return res;
});
