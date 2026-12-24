// A day off, sick days or another time, asked for by the person (CLAUDE.md §69).
import { after } from 'next/server';
import { z } from 'zod';
import { cleanNote } from '@/lib/attendance';
import { loadAttendanceSettings } from '@/lib/attendance-server';
import { REQUEST_KINDS, REQUEST_LIMITS } from '@/lib/staff-request-rules';
import { mailRequest } from '@/lib/staff-mails';
import { isWorkplaceOpen } from '@/lib/staff-panel-data';
import { sendStaffRequest } from '@/lib/staff-requests';
import { StaffInputError, staffRoute } from '../../_lib/route';

export const dynamic = 'force-dynamic';

const minute = z.number().int().min(-1440).max(2880).nullable();
const Body = z
  .object({
    kind: z.enum(REQUEST_KINDS),
    from: z.string().max(10),
    to: z.string().max(10),
    shiftId: z.string().max(40).nullable(),
    start: minute,
    end: minute,
    note: z.string().max(REQUEST_LIMITS.noteMax).nullable(),
  })
  .strict();

export const POST = staffRoute({ name: 'requests', perMinute: 30 }, Body, async ({ body, me }) => {
  const settings = await loadAttendanceSettings(me.restaurant.id);
  if (!settings || !isWorkplaceOpen(me, settings)) throw new StaffInputError('REQUESTS_OFF', 403);
  const times = body.kind === 'time' ? {} : { shiftId: null, start: null, end: null };
  const { request, isNew } = await sendStaffRequest(settings, me.staffId, { ...body, ...times, note: cleanNote(body.note) });
  // A second tap sends no second mail.
  if (isNew) {
    after(() =>
      mailRequest(me.restaurant.id, { id: me.staffId, name: me.name }, request).catch((err) =>
        console.error('[staff] request mail failed', { error: err instanceof Error ? err.name : 'unknown' }),
      ),
    );
  }
  return { request };
});
