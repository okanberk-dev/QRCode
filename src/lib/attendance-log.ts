/**
 * Staff in the activity log (CLAUDE.md §68). The entries name people and the
 * times that were corrected, so an owner can see who changed what. When a
 * person, a business or an account is deleted, that part goes with them: what
 * stays is that something was changed, when and by whom.
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/** One person was deleted: no name and no times of theirs are left. */
export async function forgetStaffInLog(staffId: string, db: Prisma.TransactionClient = prisma): Promise<void> {
  await db.$executeRaw`
    UPDATE "admin_audit_logs"
    SET "payload" = "payload" - ARRAY['staffName', 'day', 'until', 'in', 'out', 'before']
    WHERE "action" LIKE 'owner.attendance.%' AND "payload" ->> 'staffId' = ${staffId}`;
  // Entries about several people at once keep the others: names and ids are in the same order.
  await db.$executeRaw`
    UPDATE "admin_audit_logs"
    SET "payload" = "payload" || jsonb_build_object(
      'staffIds', ("payload" -> 'staffIds') - ${staffId}::text,
      'staffNames', (
        SELECT COALESCE(jsonb_agg(entry.name ORDER BY entry.place), '[]'::jsonb)
        FROM jsonb_array_elements("payload" -> 'staffNames') WITH ORDINALITY AS entry(name, place)
        WHERE "payload" -> 'staffIds' ->> (entry.place::int - 1) <> ${staffId}
      )
    )
    WHERE "action" LIKE 'owner.attendance.%' AND "payload" -> 'staffIds' @> to_jsonb(${staffId}::text)`;
}

/** Whole businesses were deleted (or their owner's account): only which business it was stays. */
export async function forgetAttendanceInLog(restaurantIds: readonly string[], db: Prisma.TransactionClient = prisma): Promise<void> {
  if (restaurantIds.length === 0) return;
  await db.$executeRaw`
    UPDATE "admin_audit_logs"
    SET "payload" = jsonb_build_object('restaurantId', "payload" -> 'restaurantId')
    WHERE "action" LIKE 'owner.attendance.%' AND "payload" ->> 'restaurantId' = ANY(${[...restaurantIds]})`;
}
