/**
 * Owner billing view helpers (client-safe, no Prisma): what a plan change
 * would mean for this workspace and when a paid card period needs extending.
 * Used by the billing card's plan picker and the panel renewal banner.
 *
 * Plan modules (CLAUDE.md §5.2): a plan that manages modules turns every
 * module it does not list off on all of the owner's businesses. Data is never
 * deleted; the impact line only names what stops working. A plan with an empty
 * `moduleKeys` does not manage modules, so it changes nothing.
 */
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { billingText } from './billing-copy';
import type { BillingLocale } from './billing-format';

/** Workspace counts from `/api/billing/summary` `usage`. */
export interface WorkspaceUsage {
  businessCount: number;
  loyaltyMembers: number;
  publishedMenus: number;
  activeSurveys: number;
}

export type InUseModule = 'loyalty' | 'menu' | 'surveys';

export interface PlanFit {
  /** The plan covers fewer businesses than the owner has (not selectable). */
  tooSmall: boolean;
  /** Modules the owner uses today that this plan would turn off. */
  lostModules: Array<{ key: InUseModule; count: number }>;
}

const IN_USE: ReadonlyArray<{ key: InUseModule; count: (u: WorkspaceUsage) => number }> = [
  { key: 'loyalty', count: (u) => u.loyaltyMembers },
  { key: 'menu', count: (u) => u.publishedMenus },
  { key: 'surveys', count: (u) => u.activeSurveys },
];

export function planFit(
  plan: { moduleKeys: readonly string[]; maxBusinesses: number | null },
  usage: WorkspaceUsage | null | undefined,
): PlanFit {
  if (!usage) return { tooSmall: false, lostModules: [] };
  const tooSmall = plan.maxBusinesses != null && usage.businessCount > plan.maxBusinesses;
  const lostModules =
    plan.moduleKeys.length === 0
      ? []
      : IN_USE.filter((m) => m.count(usage) > 0 && !plan.moduleKeys.includes(m.key)).map((m) => ({
          key: m.key,
          count: m.count(usage),
        }));
  return { tooSmall, lostModules };
}

/** "Bu pakette kapanır: Sadakat kartı (124 üye), Anketler (2 yayında)"; '' when nothing turns off. */
export function lostModulesLine(lost: PlanFit['lostModules'], locale: BillingLocale): string {
  if (lost.length === 0) return '';
  const numberLocale = locale === 'en' ? 'en-US' : 'tr-TR';
  const parts = lost.map(({ key, count }) => {
    const n = count.toLocaleString(numberLocale);
    if (key === 'loyalty') return billingText(count === 1 ? 'picker.lossLoyaltyOne' : 'picker.lossLoyalty', locale, { count: n });
    if (key === 'menu') return billingText('picker.lossMenu', locale, { count: n });
    return billingText('picker.lossSurveys', locale, { count: n });
  });
  return billingText('picker.loses', locale, { list: parts.join(', ') });
}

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
