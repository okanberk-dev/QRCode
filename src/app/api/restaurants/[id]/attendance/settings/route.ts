// Settings of staff hours (CLAUDE.md §68). The first save is the setup.
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { ATTENDANCE_LIMITS } from '@/lib/attendance';
import { attendanceRoute, readBody, readHours } from '@/lib/attendance-gate';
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
  })
  .strict();

export const PUT = attendanceRoute<{ id: string }>({ name: 'settings', perMinute: 60, change: true }, async ({ req, business, audit }) => {
  const { hours, ...rest } = await readBody(req, Body);
  const patch = { ...rest, ...(hours ? { hours: readHours(hours) } : {}) };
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
