// Signs another phone of the person out; this one leaves with "Çıkış yap".
import { z } from 'zod';
import { signOutStaffPhone } from '@/lib/staff-account';
import { StaffInputError, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const Body = z.object({ id: z.string().max(40) }).strict();

export const POST = staffRoute({ name: 'phones', perMinute: 30 }, Body, async ({ body, me }) => {
  if (body.id === me.deviceId) throw new StaffInputError('INVALID');
  await signOutStaffPhone(me.staffId, body.id);
});
