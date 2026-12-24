/**
 * Plan data for the conversion mails (trial-ending, upgrade-suggestion). Pure
 * and Prisma-free: the senders load `getActivePlans(locale)` and pass the
 * plans in, so a mail names the same plans, prices and bullets as the pricing
 * page (src/lib/plan-offer.ts).
 */
import { cheapestPlanFor, effectiveMonthlyPrice, formatPlanPrice, plansFor, type OfferPlan } from '@/lib/plan-offer';
import type { PublicPlan } from '@/lib/subscription-plans';

export type MailPlan = OfferPlan & Pick<PublicPlan, 'features' | 'isFeatured'>;

/** "Standart paketindeki her şey" / "Everything in Standard" — the lead line of a higher tier. */
const BASE_LINE = /paketindeki her şey|planındaki her şey|^everything in\b/i;

/** A plan's bullets: the "everything in …" lead line split off, then at most `max` bullets. */
export function planHighlights(features: readonly string[], max = 3): { base: string | null; items: string[] } {
  const clean = features.map((f) => f.trim()).filter(Boolean);
  const base = clean.find((f) => BASE_LINE.test(f)) ?? null;
  return { base, items: clean.filter((f) => f !== base).slice(0, max) };
}

/** "/ ay, 3 işletme için" / "/ mo, for 3 businesses": the line under a price that covers all of the owner's businesses. */
export function planPeriodLabel(businesses: number, locale: 'tr' | 'en'): string {
  return locale === 'en'
    ? `/ mo, for ${businesses} ${businesses === 1 ? 'business' : 'businesses'}`
    : `/ ay, ${businesses} işletme için`;
}

/**
 * Paid plans for a mail that cover the owner's businesses: the featured plan
 * first, then the rest cheapest tier first (at most `limit`). Contact-sales
 * plans (Franchise) have no price and are left out; the mails link to the
 * pages that offer the meeting.
 */
export function orderPlansForMail<T extends MailPlan>(plans: readonly T[], businesses = 1, limit = 3): T[] {
  const paid = plansFor(
    plans.filter((p) => !p.contactSales && effectiveMonthlyPrice(p) > 0),
    { minBusinesses: businesses },
  );
  const featured = paid.find((p) => p.isFeatured);
  const ordered = featured ? [featured, ...paid.filter((p) => p !== featured)] : paid;
  return ordered.slice(0, limit);
}

export interface MailSubscription {
  /** BillingSubscription.status ('active', 'past_due', 'canceled', 'expired', …). */
  status: string;
  renewsAt: Date | null;
  /** The linked SubscriptionPlan; null when the subscription is not linked to one. */
  plan: { id: string; moduleKeys: readonly string[]; modulesManaged: boolean } | null;
  /**
   * Modules the owner has: the plan's plus the add-ons paid by card
   * (ownerModuleKeys in src/lib/plan-modules.ts, CLAUDE.md §5.2). Absent =
   * the plan's modules only.
   */
  ownerModuleKeys?: readonly string[] | null;
}

/**
 * True for an owner paying for a smaller plan: an active, not yet ended period
 * on a plan that manages modules, where the owner has neither Pulse AI nor the
 * loyalty card (from the plan or as an add-on they already pay for). Matched
 * by modules, never by plan name (admins rename plans).
 */
export function isEntryTierSubscription(sub: MailSubscription | null | undefined, now: Date): boolean {
  if (!sub || sub.status !== 'active' || !sub.plan || !sub.plan.modulesManaged) return false;
  if (sub.renewsAt && sub.renewsAt.getTime() <= now.getTime()) return false;
  const has = sub.ownerModuleKeys ?? sub.plan.moduleKeys;
  return !has.includes('pulseAi') && !has.includes('loyalty');
}

export interface UpgradeOffer {
  planId: string;
  name: string;
  /** Monthly price for all of the owner's businesses, "₺1.400" on the Turkish page, "$28" otherwise. */
  price: string;
  /** Businesses the price covers. */
  businesses: number;
  /** What the plan adds over the entry tier: its pricing-page bullets without the "everything in" line. */
  gains: string[];
}

/**
 * The plan to suggest to an owner on free use or a smaller plan: the cheapest
 * active plan with Pulse AI that covers their businesses, other than the current one.
 */
export function pickUpgradeOffer(
  plans: readonly MailPlan[],
  currentPlanId: string | null,
  ownedBusinesses: number,
  locale: 'tr' | 'en',
): UpgradeOffer | null {
  const businesses = Math.max(1, ownedBusinesses);
  const target = cheapestPlanFor(
    plans.filter((p) => p.id !== currentPlanId && !p.contactSales && effectiveMonthlyPrice(p) > 0),
    { module: 'pulseAi', minBusinesses: businesses },
  );
  if (!target) return null;
  const gains = planHighlights(target.features, 4).items;
  if (gains.length === 0) return null;
  return {
    planId: target.id,
    name: target.name,
    price: formatPlanPrice(target, locale, businesses),
    businesses,
    gains,
  };
}
