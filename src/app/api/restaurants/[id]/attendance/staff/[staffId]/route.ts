// One staff member (CLAUDE.md §68): change, new number, left / came back,
// delete with every record.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { cleanStaffName, cleanStaffTitle } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody, readHours, readPhone } from '@/lib/attendance-gate';
import { toPanelStaff } from '@/lib/attendance-panel';
import { AttendanceError, deleteStaff, renewStaffCode, updateStaff, type StaffPatch } from '@/lib/attendance-server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

type Params = { id: string; staffId: string };

const Body = z
  .object({
    name: z.string().max(200).optional(),
    title: z.string().max(200).nullable().optional(),
    phone: z.string().max(40).nullable().optional(),
    newCode: z.literal(true).optional(),
    hours: z.array(z.array(z.number()).nullable()).nullable().optional(),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'nothing to change');

export const PATCH = attendanceRoute<Params>({ name: 'staff', perMinute: 60, change: true }, async ({ req, params, business, audit }) => {
  const { newCode, ...body } = await readBody(req, Body);
  const patch: StaffPatch = {};
  if (body.name !== undefined) {
    patch.name = cleanStaffName(body.name);
    if (!patch.name) throw new AttendanceInputError('INVALID_NAME');
  }
  if (body.title !== undefined) patch.title = cleanStaffTitle(body.title);
  if (body.phone !== undefined) patch.phone = readPhone(body.phone);
  if (body.hours !== undefined) patch.hours = body.hours && readHours(body.hours);
  if (body.archived !== undefined) patch.archived = body.archived;

  let person = await updateStaff(business.id, params.staffId, patch);
  if (newCode) person = await renewStaffCode(business.id, params.staffId);
  await audit('staff_update', {
    staffId: person.id,
    staffName: person.name,
    fields: [...Object.keys(patch), ...(newCode ? ['newCode'] : [])],
    ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
  });
  return NextResponse.json({ staff: toPanelStaff(person) });
});

export const DELETE = attendanceRoute<Params>({ name: 'staff-delete', perMinute: 30, change: true }, async ({ params, business, audit }) => {
  const person = await prisma.staffMember.findFirst({ where: { id: params.staffId, restaurantId: business.id }, select: { name: true } });
  if (!person) throw new AttendanceError('NOT_FOUND');
  await deleteStaff(business.id, params.staffId);
  await audit('staff_delete', { staffId: params.staffId, staffName: person.name });
  return NextResponse.json({ ok: true });
});
