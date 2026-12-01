/**
 * "Which plan has this?" helpers over the public plan list (client-safe, no
 * Prisma). Used by the pricing page, feature pages, panel upsell notices and
 * the trial e-mails so every surface names the same plan and price.
 *
 * A plan only counts as including a module when it manages modules
 * (`PublicPlan.moduleKeys` is empty otherwise, see toPublicPlan).
 */
import type { ExtraBusinessOffer, PublicPlan } from '@/lib/subscription-plans';

export type OfferPlan = Pick<
  PublicPlan,
  'id' | 'name' | 'moduleKeys' | 'maxBusinesses' | 'sortOrder' | 'priceMonthly' | 'tryPrices' | 'discount'
> & {
  /** Extra businesses on top of `maxBusinesses` (CLAUDE.md §15.2); absent = none. */
  extraBusiness?: ExtraBusinessOffer | null;
};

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

/**
 * Extra businesses this plan needs to cover `businesses`: 0 when the plan's own
 * limit is enough, null when even the most extras cannot cover them.
 */
export function extrasNeeded(p: OfferPlan, businesses: number | undefined): number | null {
  if (businesses == null || p.maxBusinesses == null || businesses <= p.maxBusinesses) return 0;
  const missing = businesses - p.maxBusinesses;
  const max = p.extraBusiness?.max ?? 0;
  return missing <= max ? missing : null;
}

/** Monthly price of one extra business in the page's currency (TL when the plan has TL prices). */
function extraMonthlyPrice(p: OfferPlan): number {
  const offer = p.extraBusiness;
  if (!offer) return 0;
  return (p.tryPrices ? offer.tryMonthly : offer.usdMonthly) ?? 0;
}

function covers(p: OfferPlan, q: OfferQuery): boolean {
  if (q.module && !p.moduleKeys.includes(q.module)) return false;
  if (q.minBusinesses != null && q.minBusinesses > 1 && extrasNeeded(p, q.minBusinesses) == null) return false;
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

/** Monthly price for `businesses` businesses: the plan plus the extra businesses it needs. */
export function monthlyPriceFor(p: OfferPlan, businesses?: number): number {
  return effectiveMonthlyPrice(p) + (extrasNeeded(p, businesses) ?? 0) * extraMonthlyPrice(p);
}

/**
 * "₺999" / "$20" — the plan's monthly price in the page's currency. With
 * `businesses`, the extra businesses the plan needs for them are included.
 */
export function formatPlanPrice(p: OfferPlan, locale: 'tr' | 'en', businesses?: number): string {
  const value = monthlyPriceFor(p, businesses);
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
