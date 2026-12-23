/**
 * Keeps down when the door took no scans (CLAUDE.md §68): the owner stopped
 * them, the module was off (an owner on the free plan) or the business was
 * paused. The report expects nobody whose shift began in such a time.
 *
 * Call it after anything that can open or close the door. It compares the
 * truth with what is written down, so calling it once too often changes
 * nothing; the Monday cron calls it for everyone, in case a place was missed.
 */
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { pausesAfter, pausesJson, readPauses } from '@/lib/attendance';

export async function syncDoorPauses(
  businesses: Prisma.RestaurantWhereInput,
  now: Date = new Date(),
  db: Prisma.TransactionClient = prisma,
): Promise<number> {
  const rows = await db.attendanceSettings.findMany({
    where: { restaurant: businesses },
    select: { restaurantId: true, isActive: true, pauses: true, restaurant: { select: { isActive: true, attendanceEnabled: true } } },
  });
  let changed = 0;
  for (const { restaurantId, restaurant, ...row } of rows) {
    const pauses = readPauses(row.pauses);
    const next = pausesAfter(pauses, row.isActive && restaurant.isActive && restaurant.attendanceEnabled, now);
    if (next === pauses) continue;
    await db.attendanceSettings.updateMany({ where: { restaurantId }, data: { pauses: pausesJson(next) } });
    changed += 1;
  }
  return changed;
}

/** For places where opening or closing the door is a side effect: never fails the change itself. */
export async function noteDoorChange(businesses: Prisma.RestaurantWhereInput): Promise<void> {
  await syncDoorPauses(businesses).catch((err: unknown) =>
    console.error('[attendance] pauses not noted', { error: err instanceof Error ? err.name : 'unknown' }),
  );
}
