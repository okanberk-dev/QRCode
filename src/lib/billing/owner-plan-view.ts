/**
 * Owner billing view helpers (client-safe, no Prisma): what a plan change
 * would mean for this workspace and when a paid card period needs extending.
 * Used by the billing card's plan picker and the panel renewal banner.
 *
 * Plan modules (CLAUDE.md §5.2): a plan that manages modules turns every
 * module it does not list off on all of the owner's businesses (except the
 * switches an admin pinned). Data is never deleted; the impact line only names
 * what stops working. A plan with an empty `moduleKeys` does not manage
 * modules, so it changes nothing; Genel (free base) manages them with none.
 */
import { resolveDisplayTimeZone } from '@/lib/timezone';
import { MEMBERSHIP_MODULES, PLAN_MODULES, type PlanModuleKey } from '@/lib/plan-modules-catalog';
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
  /**
   * Modules on today that this plan would turn off; `count` = what is in use
   * (loyalty members, published menus, live surveys), null for the others.
   */
  lostModules: Array<{ key: PlanModuleKey; count: number | null }>;
}

const IN_USE: ReadonlyArray<{ key: InUseModule; count: (u: WorkspaceUsage) => number }> = [
  { key: 'loyalty', count: (u) => u.loyaltyMembers },
  { key: 'menu', count: (u) => u.publishedMenus },
  { key: 'surveys', count: (u) => u.activeSurveys },
];

/**
 * What choosing `plan` would mean. A plan manages modules when it lists some,
 * or when it is Genel (the free base plan, none included). With `modules`
 * (summary `modulesOn` / `modulesPinned` and the add-ons the checkout keeps),
 * every module on today that the plan, a kept add-on or an admin pin does not
 * keep is named; without it only the three modules with usage counts are.
 */
export function planFit(
  plan: { moduleKeys: readonly string[]; maxBusinesses: number | null; freeBase?: boolean },
  usage: WorkspaceUsage | null | undefined,
  modules?: { on?: readonly string[] | null; keptAddons?: readonly string[]; pinned?: readonly string[] | null },
): PlanFit {
  if (!usage) return { tooSmall: false, lostModules: [] };
  const tooSmall = plan.maxBusinesses != null && usage.businessCount > plan.maxBusinesses;
  const manages = plan.moduleKeys.length > 0 || plan.freeBase === true;
  if (!manages) return { tooSmall, lostModules: [] };
  // Every paid plan brings the membership modules (staff hours).
  const keep = new Set([
    ...plan.moduleKeys,
    ...MEMBERSHIP_MODULES,
    ...(modules?.keptAddons ?? []),
    ...(modules?.pinned ?? []),
  ]);
  const countOf = (key: PlanModuleKey): number | null => {
    const m = IN_USE.find((x) => x.key === key);
    return m ? m.count(usage) : null;
  };
  const lostModules = modules?.on
    ? PLAN_MODULES.filter((m) => modules.on!.includes(m.key) && !keep.has(m.key)).map((m) => ({
        key: m.key,
        count: countOf(m.key),
      }))
    : IN_USE.filter((m) => m.count(usage) > 0 && !keep.has(m.key)).map((m) => ({ key: m.key, count: m.count(usage) }));
  return { tooSmall, lostModules };
}

/** "Bu pakette kapanır: Sadakat kartı (124 üye), Pulse AI"; '' when nothing turns off. */
export function lostModulesLine(lost: PlanFit['lostModules'], locale: BillingLocale): string {
  if (lost.length === 0) return '';
  const numberLocale = locale === 'en' ? 'en-US' : 'tr-TR';
  const parts = lost.map(({ key, count }) => {
    if (count != null && count > 0) {
      const n = count.toLocaleString(numberLocale);
      if (key === 'loyalty') return billingText(count === 1 ? 'picker.lossLoyaltyOne' : 'picker.lossLoyalty', locale, { count: n });
      if (key === 'menu') return billingText('picker.lossMenu', locale, { count: n });
      if (key === 'surveys') return billingText('picker.lossSurveys', locale, { count: n });
    }
    const m = PLAN_MODULES.find((x) => x.key === key);
    return m ? (locale === 'en' ? m.en : m.tr) : key;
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
