// Leaves the panel on this phone: the open workplace, or all of them.
import { z } from 'zod';
import { closeStaffSessions } from '@/lib/staff-account';
import { signedOut, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ all: z.boolean() }).strict();

export const POST = staffRoute({ name: 'signout', perMinute: 20 }, Body, async ({ req, body, sessions, me }) => {
  const gone = body.all ? sessions : [me];
  await closeStaffSessions(gone.map((session) => session.token));
  return signedOut(req, sessions.filter((session) => !gone.includes(session)), gone);
});
