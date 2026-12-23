// The shift plan: single days of single people (CLAUDE.md §68).
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ATTENDANCE_LIMITS, isDayKey, readDayPlan } from '@/lib/attendance';
import { AttendanceInputError, attendanceRoute, readBody } from '@/lib/attendance-gate';
import { plannableDays } from '@/lib/attendance-panel';
import { savePlan, type PlanChange } from '@/lib/attendance-server';
import { dayKeyInZone } from '@/lib/period-window';
import { resolveDisplayTimeZone } from '@/lib/timezone';

export const dynamic = 'force-dynamic';

const Body = z
  .object({
    changes: z
      .array(
        z
          .object({
            staffId: z.string().min(1).max(64),
            day: z.string().refine(isDayKey, 'not a day'),
            // [start, end] in minutes after midnight, "off", or null = the usual hours again.
            hours: z.union([z.tuple([z.number(), z.number()]), z.literal('off'), z.null()]),
          })
          .strict(),
      )
      .min(1)
      // Everybody's week at once ("copy last week").
      .max(ATTENDANCE_LIMITS.staffMax * 7),
  })
  .strict();

export const PUT = attendanceRoute<{ id: string }>({ name: 'plan', perMinute: 120, change: true }, async ({ req, business, audit }) => {
  const { changes } = await readBody(req, Body);
  const range = plannableDays(dayKeyInZone(new Date(), resolveDisplayTimeZone()));
  const plan = changes.map(({ staffId, day, hours }): PlanChange => {
    if (day < range.from || day > range.to) throw new AttendanceInputError('BAD_DAY');
    if (hours === null || hours === 'off') return { staffId, day, hours };
    const times = readDayPlan(hours[0], hours[1]);
    if (!times) throw new AttendanceInputError('BAD_TIMES');
    return { staffId, day, hours: times };
  });
  const result = await savePlan(business.id, plan);
  const days = plan.map((change) => change.day).sort();
  await audit('plan', { from: days[0], to: days.at(-1), days: result.saved, people: new Set(plan.map((change) => change.staffId)).size });
  return NextResponse.json(result);
});
