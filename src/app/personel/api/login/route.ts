// Signing in with a password (CLAUDE.md §69). One answer for "no such
// person" and "wrong password", in the same time.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { readStaffIdentity } from '@/lib/staff-access';
import { signInStaff } from '@/lib/staff-account';
import { StaffInputError, openRoute, signedIn, spend } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const QUARTER = 15 * 60_000;

const Body = z.object({ who: z.string().max(254), password: z.string().min(1).max(200), slug: z.string().max(80).nullable() }).strict();

export const POST = openRoute({ name: 'login', perMinute: 30 }, Body, async ({ req, body, tokens, ip }) => {
  const identity = readStaffIdentity(body.who);
  if (!identity) throw new StaffInputError('BAD_WHO');
  // Four digits alone name nobody: they belong to a business.
  if (identity.kind === 'code' && !body.slug) throw new StaffInputError('NEED_PLACE');
  const slug = body.slug && /^[a-z0-9-]{1,80}$/.test(body.slug) ? body.slug : null;
  const who = createHash('sha256').update(`${identity.kind}:${identity.value}:${identity.kind === 'code' ? slug : ''}`).digest('hex').slice(0, 24);
  await spend(`login-ip:${ip}`, 60, QUARTER);
  await spend(`login-who:${who}`, 10, QUARTER);
  // Numbers are short: whoever goes through them is slowed down for the whole business.
  if (identity.kind === 'code') await spend(`login-place:${slug}`, 60, 60 * 60_000);
  const opened = await signInStaff({ identity, password: body.password, slug, tokens, userAgent: req.headers.get('user-agent') });
  if (!opened) throw new StaffInputError('NO_MATCH', 401);
  return signedIn(req, tokens, opened);
});
