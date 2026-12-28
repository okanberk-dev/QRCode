import { FREE_PLAN } from '@/lib/free-tier';
import { extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import type { ExtraBusinessOffer } from '@/lib/subscription-plans';

/**
 * Admin billing rules shared by the admin routes and MemberBillingModal
 * (CLAUDE.md §15.2). Client-safe: no Prisma.
 */

/**
 * Error code when an admin cannot put the owner on the free plan (an active
 * plan subscription would outrank it). Any business count is allowed: the
 * free plan keeps every business the owner has (src/lib/free-tier.ts).
 */
export const ADMIN_FREE_PLAN_REFUSED = 'free_plan_refused';

/**
 * True when an admin edit moves the owner onto the free plan from another
 * plan. The move turns paid modules off (src/lib/free-tier.ts), the same as a
 * lapsed trial or card period; an owner already on it is left as is.
 */
export function isMoveToFreePlan(nextPlan: string | null | undefined, currentPlan: string | null | undefined): boolean {
  return nextPlan === FREE_PLAN && currentPlan !== FREE_PLAN;
}

/**
 * Message when the owner would keep an active plan subscription on the free
 * plan (the active plan's business cap and modules would win over the free
 * plan's), or null. The subscription is canceled in billing first.
 */
export function adminFreePlanSubscriptionRefusal(
  sub: { status: string | null; subscriptionPlanId: string | null } | null | undefined,
): string | null {
  if (!sub || sub.status !== 'active' || !sub.subscriptionPlanId) return null;
  return 'Bu sahibin aktif bir paket aboneliği var. Ücretsiz kullanıma almak için önce faturalandırmada aboneliği iptal edin.';
}

/** Error code when an admin picks "Aylık" / "Yıllık" without a package. */
export const PLAN_NEEDS_PACKAGE = 'plan_needs_package';

/**
 * "Aylık" and "Yıllık" are payment periods, not packages. Set alone, the owner
 * read "Yıllık, etkin" in Faturalama and "no active plan" in Modüller, with
 * every module left on (src/lib/account-status.ts). True when the save would
 * leave a running monthly / yearly period without a package; a row that was
 * already like that can still be saved unchanged (address, note, amount).
 */
export function needsPackage(
  next: { plan: string | null | undefined; status: string | null | undefined; subscriptionPlanId: string | null | undefined },
  before: { plan: string | null; subscriptionPlanId: string | null } | null | undefined,
): boolean {
  if (next.plan !== 'monthly' && next.plan !== 'yearly') return false;
  if (next.subscriptionPlanId || next.status === 'canceled') return false;
  return !(before && before.plan === next.plan && !before.subscriptionPlanId);
}

/** Extra businesses typed in the admin form → whole number ≥ 0 (anything else → 0). */
export function parseAdminExtras(value: string | number | null | undefined): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : 0;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

/** Catalog row the admin billing modal reads (GET /api/admin/members/[id]/billing). */
export interface AdminTierAmounts {
  monthlyAmount: number | null;
  yearlyAmountTotal: number | null;
  extraBusiness?: ExtraBusinessOffer | null;
}

/**
 * Canonical USD amount for one period of a tier plus `extras` extra
 * businesses: the plan price plus n × the extra price, a year = 10 months
 * (same formula as extraBusinessesAmount / paynkolayCheckoutAmounts). Null
 * when there is no tier or cycle, or when extras are asked for but the plan
 * has no USD extra price or offers fewer: the admin types the amount then.
 */
export function adminCanonicalAmount(
  tier: AdminTierAmounts | null | undefined,
  cycle: string | null | undefined,
  extras: number,
): number | null {
  if (!tier) return null;
  const base = cycle === 'yearly' ? tier.yearlyAmountTotal : cycle === 'monthly' ? tier.monthlyAmount : null;
  if (base == null) return null;
  if (!(extras > 0)) return base;
  const offer = tier.extraBusiness;
  const unit = offer?.usdMonthly;
  if (!offer || unit == null || !(unit > 0) || extras > offer.max) return null;
  return base + extras * (cycle === 'yearly' ? extraBusinessYearlyPrice(unit) : unit);
}
