// Deletes one stay (CLAUDE.md §68). Also while the module is off: the
// employer has to be able to answer a request for deletion.
import { NextResponse } from 'next/server';
import { clockAt } from '@/lib/attendance';
import { attendanceRoute } from '@/lib/attendance-gate';
import { AttendanceError, deleteShift } from '@/lib/attendance-server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export const DELETE = attendanceRoute<{ id: string; shiftId: string }>(
  { name: 'shift-delete', perMinute: 60, change: false },
  async ({ params, business, audit }) => {
    const shift = await prisma.staffShift.findFirst({
      where: { id: params.shiftId, restaurantId: business.id },
      select: { inAt: true, outAt: true, staff: { select: { name: true } } },
    });
    if (!shift) throw new AttendanceError('NOT_FOUND');
    const { staffId, day } = await deleteShift(business.id, params.shiftId);
    await audit('shift_delete', {
      staffId,
      staffName: shift.staff.name,
      day,
      in: clockAt(shift.inAt),
      out: shift.outAt ? clockAt(shift.outAt) : null,
    });
    return NextResponse.json({ ok: true });
  },
);
