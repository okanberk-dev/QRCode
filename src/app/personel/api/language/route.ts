import { NextResponse } from 'next/server';
import { z } from 'zod';
import { openRoute, setStaffLanguage } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ lang: z.enum(['tr', 'en']) }).strict();

export const POST = openRoute({ name: 'language', perMinute: 30 }, Body, async ({ req, body }) => {
  const res = NextResponse.json({ ok: true });
  setStaffLanguage(res, req, body.lang);
  return res;
});
