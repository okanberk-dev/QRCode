/**
 * "Which plan has this?" helpers over the public plan list (client-safe, no
 * Prisma). Used by the pricing page, feature pages, panel upsell notices and
 * the trial e-mails so every surface names the same plan and price.
 *
 * A plan only counts as including a module when it manages modules
 * (`PublicPlan.moduleKeys` is empty otherwise, see toPublicPlan).
 */
import type { PublicPlan } from '@/lib/subscription-plans';

export type OfferPlan = Pick<
  PublicPlan,
  'id' | 'name' | 'moduleKeys' | 'maxBusinesses' | 'sortOrder' | 'priceMonthly' | 'tryPrices' | 'discount'
>;

export interface OfferQuery {
  /** Plan module key (src/lib/plan-modules-catalog.ts). */
  module?: string;
  /** Minimum number of businesses the plan must cover. */
  minBusinesses?: number;
}

/** Monthly price shown today: TRY on the Turkish page, USD otherwise; discount applied. */
export function effectiveMonthlyPrice(p: OfferPlan): number {
  if (p.tryPrices) return p.tryPrices.monthly;
  return p.discount?.active && p.discount.discountedMonthly < p.priceMonthly
    ? p.discount.discountedMonthly
    : p.priceMonthly;
}

function covers(p: OfferPlan, q: OfferQuery): boolean {
  if (q.module && !p.moduleKeys.includes(q.module)) return false;
  if (q.minBusinesses != null && q.minBusinesses > 1) {
    if (p.maxBusinesses != null && p.maxBusinesses < q.minBusinesses) return false;
  }
  return true;
}

function byOrder(a: OfferPlan, b: OfferPlan): number {
  return a.sortOrder - b.sortOrder || effectiveMonthlyPrice(a) - effectiveMonthlyPrice(b);
}

/** Plans that satisfy the query, cheapest tier first. */
export function plansFor<T extends OfferPlan>(plans: readonly T[], q: OfferQuery): T[] {
  return plans.filter((p) => covers(p, q)).sort(byOrder);
}

/** Cheapest plan that satisfies the query, or null. */
export function cheapestPlanFor<T extends OfferPlan>(plans: readonly T[], q: OfferQuery): T | null {
  return plansFor(plans, q)[0] ?? null;
}

/** True when every plan satisfies the query (e.g. a core feature). */
export function inEveryPlan(plans: readonly OfferPlan[], q: OfferQuery): boolean {
  return plans.length > 0 && plans.every((p) => covers(p, q));
}

/** "₺999" / "$20" — the plan's monthly price in the page's currency. */
export function formatPlanPrice(p: OfferPlan, locale: 'tr' | 'en'): string {
  const value = effectiveMonthlyPrice(p);
  if (p.tryPrices) {
    return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
      style: 'currency',
      currency: 'TRY',
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value);
  }
  return `$${value.toLocaleString('en-US')}`;
}

/** "Büyüme ve Zincir" / "Growth and Scale" — plan names joined for a sentence. */
export function joinPlanNames(names: readonly string[], locale: 'tr' | 'en'): string {
  if (names.length <= 1) return names[0] ?? '';
  const and = locale === 'tr' ? ' ve ' : ' and ';
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}
