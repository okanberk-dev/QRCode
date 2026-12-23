// Days off and sick days, for some people or everyone (CLAUDE.md §68).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, daysBetween, isDayKey } from '@/lib/attendance';
import { attendanceRoute, readBody } from '@/lib/attendance-gate';
import { AttendanceError, setLeave } from '@/lib/attendance-server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const Day = z.string().refine(isDayKey, 'not a day');
const Body = z
  .object({
    staffIds: z.union([z.literal('everyone'), z.array(z.string().min(1).max(64)).min(1).max(ATTENDANCE_LIMITS.staffMax)]),
    from: Day,
    to: Day,
    kind: z.enum(['leave', 'sick']).nullable(),
  })
  .strict()
  .refine(({ from, to }) => {
    const days = daysBetween(from, to).length;
    return days >= 1 && days <= ATTENDANCE_LIMITS.leaveDaysMax;
  }, `1 to ${ATTENDANCE_LIMITS.leaveDaysMax} days`);

export const POST = attendanceRoute<{ id: string }>({ name: 'leave', perMinute: 60, change: true }, async ({ req, business, audit }) => {
  const { staffIds, from, to, kind } = await readBody(req, Body);
  let marked: { staffIds: string[]; staffNames: string[] } | { everyone: true } = { everyone: true };
  if (staffIds !== 'everyone') {
    // One unknown person refuses the whole list, nothing is marked halfway.
    const ids = [...new Set(staffIds)];
    const people = await prisma.staffMember.findMany({ where: { restaurantId: business.id, id: { in: ids } }, select: { id: true, name: true } });
    if (people.length !== ids.length) throw new AttendanceError('NOT_FOUND');
    marked = { staffIds: people.map((person) => person.id), staffNames: people.map((person) => person.name) };
  }
  const result = await setLeave(business.id, staffIds, daysBetween(from, to), kind);
  // Whether somebody was ill is health data: it stays out of the activity log.
  await audit('leave', { cleared: kind === null, from, to, people: result.people, ...marked });
  return NextResponse.json(result);
});
