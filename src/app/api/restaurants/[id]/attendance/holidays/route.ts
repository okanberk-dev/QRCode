// Days the whole business is closed (CLAUDE.md §68): nobody is expected then.
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, daysBetween, isDayKey } from '@/lib/attendance';
import { attendanceRoute, readBody } from '@/lib/attendance-gate';
import { toPanelSettings } from '@/lib/attendance-page';
import { setHolidays } from '@/lib/attendance-server';

export const dynamic = 'force-dynamic';

const Day = z.string().refine(isDayKey, 'not a day');
const Body = z
  .object({ from: Day, to: Day, closed: z.boolean() })
  .strict()
  .refine(({ from, to }) => {
    const days = daysBetween(from, to).length;
    return days >= 1 && days <= ATTENDANCE_LIMITS.leaveDaysMax;
  }, `1 to ${ATTENDANCE_LIMITS.leaveDaysMax} days`);

export const POST = attendanceRoute<{ id: string }>({ name: 'holidays', perMinute: 90, change: true }, async ({ req, business, audit }) => {
  const { from, to, closed } = await readBody(req, Body);
  const settings = await setHolidays(business.id, daysBetween(from, to), closed);
  await audit('holidays', { from, to, closed });
  return NextResponse.json({ settings: toPanelSettings(business.slug, settings) });
});
