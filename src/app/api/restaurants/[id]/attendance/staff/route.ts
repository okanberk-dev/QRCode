// Adds people; each one gets a free number (CLAUDE.md §68). How they get into
// their own panel is decided person by person (staff/[staffId]/access).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, cleanStaffName, cleanStaffTitle, isDayKey } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody, readEmail, readPhone } from '@/lib/attendance-gate';
import { toPanelStaff } from '@/lib/attendance-panel';
import { addStaff } from '@/lib/attendance-server';

export const dynamic = 'force-dynamic';

const Person = z
  .object({
    name: z.string().max(200),
    title: z.string().max(200).nullish(),
    phone: z.string().max(40).nullish(),
    email: z.string().max(300).nullish(),
  })
  .strict();
const Body = z
  .object({
    people: z.array(Person).min(1).max(ATTENDANCE_LIMITS.bulkMax),
    /** The first day of all of them; without it they start now. */
    startedOn: z.string().refine(isDayKey, 'not a day').optional(),
  })
  .strict();

export const POST = attendanceRoute<{ id: string }>({ name: 'staff-add', perMinute: 30, change: true }, async ({ req, business, audit }) => {
  const body = await readBody(req, Body);
  const people = body.people.map((person, index) => {
    const name = cleanStaffName(person.name);
    if (!name) throw new AttendanceInputError('INVALID_NAME', { index });
    return {
      name,
      title: cleanStaffTitle(person.title),
      phone: readPhone(person.phone, { index }),
      email: readEmail(person.email, { index }),
      startedOn: body.startedOn,
    };
  });
  const added = await addStaff(business.id, people);
  await audit('staff_add', { count: added.length, staffIds: added.map((person) => person.id), staffNames: added.map((person) => person.name) });
  return NextResponse.json({ staff: added.map((person) => toPanelStaff(person)) });
});
