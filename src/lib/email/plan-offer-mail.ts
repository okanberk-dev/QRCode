/**
 * Plan data for the conversion mails (trial-ending, upgrade-suggestion). Pure
 * and Prisma-free: the senders load `getActivePlans(locale)` and pass the
 * plans in, so a mail names the same plans, prices and bullets as the pricing
 * page (src/lib/plan-offer.ts).
 */
import { businessCountLabel } from '@/lib/plan-catalog';
import {
  addonPriceOn,
  cheapestPlanFor,
  effectiveMonthlyPrice,
  formatAddonPrice,
  formatPlanPrice,
  freeBasePlan,
  isPerBusinessPlan,
  type AddonPlan,
  type AddonPrice,
  type OfferPlan,
} from '@/lib/plan-offer';
import { moduleBody, moduleName } from '@/lib/module-addon-copy';
import type { PublicPlan } from '@/lib/subscription-plans';

export type MailPlan = OfferPlan & Pick<PublicPlan, 'features' | 'isFeatured'>;

/** "Başlangıç paketindeki her şey" / "Everything in Starter" — the lead line of a higher tier. */
const BASE_LINE = /paketindeki her şey|planındaki her şey|^everything in\b/i;

/** A plan's bullets: the "everything in …" lead line split off, then at most `max` bullets. */
export function planHighlights(features: readonly string[], max = 3): { base: string | null; items: string[] } {
  const clean = features.map((f) => f.trim()).filter(Boolean);
  const base = clean.find((f) => BASE_LINE.test(f)) ?? null;
  return { base, items: clean.filter((f) => f !== base).slice(0, max) };
}

/**
 * "/ ay · işletme başına" (per-business plan, CLAUDE.md §15.2) or
 * "/ ay · 3 işletme dahil" — the line under a plan price.
 */
export function planPeriodLabel(maxBusinesses: number | null, locale: 'tr' | 'en', perBusiness = false): string {
  const per = locale === 'en' ? '/ mo' : '/ ay';
  if (perBusiness) return `${per} · ${locale === 'en' ? 'per business' : 'işletme başına'}`;
  if (maxBusinesses == null || maxBusinesses < 1) return per;
  const count =
    locale === 'en'
      ? maxBusinesses === 1
        ? '1 business'
        : `${maxBusinesses} businesses included`
      : businessCountLabel(maxBusinesses, 'tr');
  return `${per} · ${count}`;
}

/**
 * Paid plans for a mail: the featured plan first, then the rest cheapest tier
 * first (at most `limit`). Contact-sales plans (Franchise) have no price and
 * are left out; the mails link to the pricing page, which offers the meeting.
 */
export function orderPlansForMail<T extends MailPlan>(plans: readonly T[], limit = 3): T[] {
  const paid = plans
    .filter((p) => !p.contactSales && effectiveMonthlyPrice(p) > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || effectiveMonthlyPrice(a) - effectiveMonthlyPrice(b));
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
 * True for an owner paying for the entry tier (Başlangıç): an active, not yet
 * ended period on a plan that manages modules, where the owner has neither
 * Pulse AI nor the loyalty card (from the plan or as a paid add-on, so an
 * owner who already bought them is not asked to upgrade for them). Matched by
 * modules, never by plan name (admins rename plans).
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
  /** "₺999" on the Turkish page, "$20" otherwise. */
  price: string;
  maxBusinesses: number | null;
  /** Per-business plan: the price is for one business (isPerBusinessPlan). */
  perBusiness?: boolean;
  /** What the plan adds over the entry tier: its pricing-page bullets without the "everything in" line. */
  gains: string[];
  /**
   * 'module': the Genel model (CLAUDE.md §15.2) — one module bought on its own
   * (name and price are the module's). Absent = a plan.
   */
  kind?: 'plan' | 'module';
  /** The suggested module (kind 'module'). */
  moduleKey?: string;
}

/** Modules worth suggesting to a busy owner, in order (the first one they do not have yet). */
const SUGGESTED_MODULES = ['pulseAi', 'loyalty'] as const;

/**
 * The plan to suggest to an entry-tier owner: the cheapest active plan with
 * Pulse AI that covers the owner's businesses, other than the current one.
 */
export function pickUpgradeOffer(
  plans: readonly MailPlan[],
  currentPlanId: string | null,
  ownedBusinesses: number,
  locale: 'tr' | 'en',
  /** Module prices (moduleAddonPrices) for the Genel model; empty = plans only. */
  modulePrices: readonly AddonPrice[] = [],
  /** Modules the owner already has (plan + add-ons). */
  ownedModules: readonly string[] = [],
): UpgradeOffer | null {
  const target = cheapestPlanFor(
    plans.filter((p) => p.id !== currentPlanId && !p.contactSales && effectiveMonthlyPrice(p) > 0),
    { module: 'pulseAi', minBusinesses: Math.max(1, ownedBusinesses) },
  );
  if (!target) {
    // Genel model: no priced plan includes the module; suggest the module itself.
    const base = freeBasePlan(plans);
    if (!base) return null;
    for (const key of SUGGESTED_MODULES) {
      if (ownedModules.includes(key)) continue;
      const price = addonPriceOn(base as AddonPlan, key, modulePrices);
      if (!price) continue;
      const body = moduleBody(key, locale);
      return {
        planId: base.id,
        name: moduleName(key, locale),
        price: formatAddonPrice(price, locale),
        maxBusinesses: null,
        perBusiness: false,
        gains: body ? [body] : [],
        kind: 'module',
        moduleKey: key,
      };
    }
    return null;
  }
  const gains = planHighlights(target.features, 4).items;
  if (gains.length === 0) return null;
  return {
    planId: target.id,
    name: target.name,
    price: formatPlanPrice(target, locale),
    maxBusinesses: target.maxBusinesses,
    perBusiness: isPerBusinessPlan(target),
    gains,
  };
}
