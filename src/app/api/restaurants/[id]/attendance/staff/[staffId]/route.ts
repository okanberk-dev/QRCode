// One staff member (CLAUDE.md §68): change, new number, left / came back,
// delete with every record.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cleanStaffName, cleanStaffTitle, clockAt, isDayKey } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody, readEmail, readHours, readPhone, whoClicked } from '@/lib/attendance-gate';
import { toPanelStaff } from '@/lib/attendance-panel';
import { bringBack, deleteStaff, markLeft, updateStaff, type StaffPatch, type StaffView } from '@/lib/attendance-server';
import { loadStaffAccess } from '@/lib/staff-account';

export const dynamic = 'force-dynamic';

type Params = { id: string; staffId: string };

const Day = z.string().refine(isDayKey, 'not a day');
const Left = z.object({ archived: z.literal(true), endedOn: Day.optional() }).strict();
const Back = z.object({ archived: z.literal(false) }).strict();
const Change = z
  .object({
    name: z.string().max(200).optional(),
    title: z.string().max(200).nullable().optional(),
    phone: z.string().max(40).nullable().optional(),
    email: z.string().max(300).nullable().optional(),
    newCode: z.literal(true).optional(),
    hours: z.array(z.array(z.number()).nullable()).nullable().optional(),
    startedOn: Day.optional(),
    /** Of somebody who has left already. */
    endedOn: Day.optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'nothing to change');
const Body = z.union([Left, Back, Change]);

const asPanelStaff = async (restaurantId: string, staff: StaffView) =>
  toPanelStaff(staff, undefined, (await loadStaffAccess(restaurantId, new Date(), [staff.id])).get(staff.id));

export const PATCH = attendanceRoute<Params>({ name: 'staff', perMinute: 60, change: true }, async ({ req, params, actor, business, audit }) => {
  const body = await readBody(req, Body);
  if ('archived' in body) {
    const { staff, checkedOutAt } = body.archived
      ? await markLeft(business.id, params.staffId, body.endedOn ?? null, whoClicked(actor).id)
      : { staff: await bringBack(business.id, params.staffId), checkedOutAt: null };
    await audit('staff_update', {
      staffId: staff.id,
      staffName: staff.name,
      fields: ['archived'],
      archived: body.archived,
      ...(checkedOutAt ? { out: clockAt(checkedOutAt) } : {}),
    });
    return NextResponse.json({ staff: await asPanelStaff(business.id, staff), checkedOutAt: checkedOutAt && clockAt(checkedOutAt) });
  }

  const { name, title, phone, email, hours, ...rest } = body;
  const patch: StaffPatch = {
    ...rest,
    ...(name !== undefined ? { name: cleanStaffName(name) } : {}),
    ...(title !== undefined ? { title: cleanStaffTitle(title) } : {}),
    ...(phone !== undefined ? { phone: readPhone(phone) } : {}),
    ...(email !== undefined ? { email: readEmail(email) } : {}),
    ...(hours !== undefined ? { hours: hours && readHours(hours) } : {}),
  };
  if (patch.name === '') throw new AttendanceInputError('INVALID_NAME');
  const staff = await updateStaff(business.id, params.staffId, patch);
  await audit('staff_update', { staffId: staff.id, staffName: staff.name, fields: Object.keys(patch) });
  return NextResponse.json({ staff: await asPanelStaff(business.id, staff) });
});

// Also while the module is off: the employer has to be able to answer a
// request for deletion without buying anything.
export const DELETE = attendanceRoute<Params>({ name: 'staff-delete', perMinute: 30, change: false }, async ({ params, business, audit }) => {
  await deleteStaff(business.id, params.staffId);
  // Without the name: nothing about the person is left, in the log neither.
  await audit('staff_delete', { staffId: params.staffId });
  return NextResponse.json({ ok: true });
});
