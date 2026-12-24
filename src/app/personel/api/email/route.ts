// The address answers and a new password are sent to.
import { z } from 'zod';
import { staffEmail } from '@/lib/staff-access';
import { changeStaffEmail } from '@/lib/staff-account';
import { StaffInputError, spend, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ email: z.string().max(254).nullable(), password: z.string().max(200).nullable() }).strict();

export const POST = staffRoute({ name: 'email', perMinute: 20 }, Body, async ({ body, me }) => {
  await spend(`password:${me.staffId}`, 10, 15 * 60_000);
  const email = body.email?.trim() ? staffEmail(body.email) : null;
  if (body.email?.trim() && !email) throw new StaffInputError('INVALID_EMAIL');
  await changeStaffEmail(me, email, body.password);
  return { email };
});
