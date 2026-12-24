/**
 * When a paid card period needs extending: the panel's renewal banner
 * (client-safe, no Prisma).
 */
import { resolveDisplayTimeZone } from '@/lib/timezone';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar day of `d` in the display time zone (CLAUDE.md §46), as a UTC midnight timestamp. */
function dayIndex(d: Date, timeZone: string): number {
  const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(d)
    .split('-')
    .map(Number);
  return Date.UTC(y, m - 1, day);
}

/**
 * Calendar days until a paid card period ends, when it is inside the reminder
 * window (0 = ends today, 1 = tomorrow); null otherwise. Only PayNKolay
 * periods qualify: they never renew by themselves (CLAUDE.md §44), and
 * admin-managed plans do not need the owner to pay.
 */
export function renewalDaysLeft(
  sub: { source?: string | null; status?: string | null; renewsAt?: string | null },
  now: Date,
  windowDays = 7,
  timeZone: string = resolveDisplayTimeZone(),
): number | null {
  if (sub.source !== 'paynkolay' || sub.status !== 'active' || !sub.renewsAt) return null;
  const end = new Date(sub.renewsAt);
  if (!Number.isFinite(end.getTime()) || end.getTime() <= now.getTime()) return null;
  const days = Math.round((dayIndex(end, timeZone) - dayIndex(now, timeZone)) / DAY_MS);
  return days <= windowDays ? days : null;
}
