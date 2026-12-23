// A manager adds or corrects a stay by hand (CLAUDE.md §68).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, clockAt, clockText, isDayKey } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody, whoClicked } from '@/lib/attendance-gate';
import { AttendanceError, saveShift } from '@/lib/attendance-server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const DAY = 24 * 60;
// Minutes count from midnight of the WORKING day, as the panel lists them:
// 1470 is 00:30 of a night shift that began the evening before, -15 is
// 23:45 before a shift that starts at midnight.
const Minute = z.number().int().min(-DAY).max(2 * DAY - 1);

const Body = z
  .object({
    staffId: z.string().min(1).max(64),
    shiftId: z.string().min(1).max(64).nullable(),
    day: z.string().refine(isDayKey, 'not a day'),
    start: Minute,
    end: Minute.nullable(),
    note: z.string().max(ATTENDANCE_LIMITS.noteMax).nullable(),
    /** The record as the dialog showed it, null for a new one: one that has changed since is not overwritten. */
    seen: z.object({ start: Minute, end: Minute.nullable() }).strict().nullable(),
  })
  .strict()
  .refine(({ shiftId, seen }) => (shiftId === null) === (seen === null), 'an existing record needs what was seen of it');

function cleanNote(note: string | null): string | null {
  return note?.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim() || null;
}

export const POST = attendanceRoute<{ id: string }>({ name: 'shift', perMinute: 60, change: true }, async ({ req, actor, business, audit }) => {
  const { staffId, shiftId, day, start, end, note, seen } = await readBody(req, Body);
  if (end !== null) {
    // An end at or before the start is on the next day; one stay is never longer than a day.
    const until = end > start ? end : end + DAY;
    if (until <= start || until - start > DAY) throw new AttendanceInputError('BAD_TIMES');
  }
  const [person, before] = await Promise.all([
    prisma.staffMember.findFirst({ where: { id: staffId, restaurantId: business.id }, select: { name: true } }),
    shiftId
      ? prisma.staffShift.findFirst({ where: { id: shiftId, staffId, restaurantId: business.id }, select: { inAt: true, outAt: true } })
      : null,
  ]);
  if (!person || (shiftId && !before)) throw new AttendanceError('NOT_FOUND');
  const id = await saveShift(business.id, staffId, shiftId, { day, start, end, note: cleanNote(note), seen }, whoClicked(actor).id);
  await audit('shift_save', {
    staffId,
    staffName: person.name,
    day,
    in: clockText(start),
    out: end === null ? null : clockText(end),
    before: before ? { in: clockAt(before.inAt), out: before.outAt ? clockAt(before.outAt) : null } : null,
  });
  return NextResponse.json({ id });
});
