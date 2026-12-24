// Their own password: the first one, or another one after typing the old one.
import { z } from 'zod';
import { changeStaffPassword } from '@/lib/staff-account';
import { spend, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ current: z.string().max(200).nullable(), next: z.string().max(200) }).strict();

export const POST = staffRoute({ name: 'password', perMinute: 20 }, Body, async ({ body, me }) => {
  await spend(`password:${me.staffId}`, 10, 15 * 60_000);
  await changeStaffPassword(me, body.current, body.next);
});
