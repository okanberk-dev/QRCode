// Settings of staff hours (CLAUDE.md §68). The first save is the setup.
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, OVERTIME_HOURS, readShiftTypes } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody, readHours } from '@/lib/attendance-gate';
import { toPanelSettings } from '@/lib/attendance-page';
import { loadAttendanceSettings, saveAttendanceSettings } from '@/lib/attendance-server';

export const dynamic = 'force-dynamic';

const Body = z
  .object({
    hours: z.array(z.array(z.number()).nullable()).optional(),
    graceMinutes: z.number().int().min(0).max(ATTENDANCE_LIMITS.graceMax).optional(),
    weeklyReport: z.boolean().optional(),
    isActive: z.boolean().optional(),
    doorMode: z.enum(['print', 'screen']).optional(),
    keypad: z.boolean().optional(),
    geoCheck: z.boolean().optional(),
    geoStrict: z.boolean().optional(),
    radiusMeters: z.number().int().min(ATTENDANCE_LIMITS.radiusMin).max(ATTENDANCE_LIMITS.radiusMax).optional(),
    shiftTypes: z
      .array(z.object({ name: z.string().max(100), start: z.number().int(), end: z.number().int() }).strict())
      .max(ATTENDANCE_LIMITS.shiftTypesMax)
      .optional(),
    overtime: z
      .object({
        weekHours: z.number().refine((n) => (OVERTIME_HOURS as readonly number[]).includes(n), 'not a choice').optional(),
        breaks: z.boolean().optional(),
      })
      .strict()
      .optional(),
    requestsOpen: z.boolean().optional(),
    requestMails: z.boolean().optional(),
  })
  .strict();

export const PUT = attendanceRoute<{ id: string }>({ name: 'settings', perMinute: 60, change: true }, async ({ req, business, audit }) => {
  const { hours, ...rest } = await readBody(req, Body);
  const shiftTypes = rest.shiftTypes && readShiftTypes(rest.shiftTypes);
  // A shift without a name or with impossible times is refused, not dropped in silence.
  if (shiftTypes && shiftTypes.length !== rest.shiftTypes!.length) throw new AttendanceInputError('BAD_SHIFT');
  const patch = { ...rest, ...(shiftTypes ? { shiftTypes } : {}), ...(hours ? { hours: readHours(hours) } : {}) };
  const isSetup = (await loadAttendanceSettings(business.id)) === null;
  const save = () => saveAttendanceSettings(business.id, patch);
  const settings = await save().catch((err: unknown) => {
    // Two first saves at the same moment: the row exists now, so this one changes it.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return save();
    throw err;
  });
  await audit(isSetup ? 'setup' : 'settings', { ...rest, ...(hours ? { hoursChanged: true } : {}) });
  return NextResponse.json({ settings: toPanelSettings(business.slug, settings) });
});
