/**
 * "Which plan has this?" helpers over the public plan list (client-safe, no
 * Prisma). Used by the pricing page, feature pages, panel upsell notices and
 * the trial e-mails so every surface names the same plan and price.
 *
 * A plan only counts as including a module when it manages modules
 * (`PublicPlan.moduleKeys` is empty otherwise, see toPublicPlan).
 */
import { isMembershipModule } from '@/lib/plan-modules-catalog';
import type { ExtraBusinessOffer, PublicPlan } from '@/lib/subscription-plans';

export type OfferPlan = Pick<
  PublicPlan,
  'id' | 'name' | 'moduleKeys' | 'maxBusinesses' | 'sortOrder' | 'priceMonthly' | 'tryPrices' | 'discount' | 'modulesManaged'
> & {
  /** Contact-sales plan (Franchise): never recommended as the cheapest buy. */
  contactSales?: boolean;
  /** Extra businesses on top of `maxBusinesses` (CLAUDE.md §15.2); absent = none. */
  extraBusiness?: ExtraBusinessOffer | null;
};

export interface OfferQuery {
  /** Plan module key (src/lib/plan-modules-catalog.ts). */
  module?: string;
  /** Minimum number of businesses the plan must cover. */
  minBusinesses?: number;
}

/** True when the plan opens the module; a membership module (staff hours) comes with every plan. */
export function planIncludes(p: Pick<OfferPlan, 'moduleKeys'>, module: string): boolean {
  return isMembershipModule(module) || p.moduleKeys.includes(module);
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
  if (q.module && !planIncludes(p, q.module)) return false;
  if (q.minBusinesses != null && q.minBusinesses > 1 && extrasNeeded(p, q.minBusinesses) == null) return false;
  return true;
}

/** Business limit for a tie-break: no limit sorts as the largest plan. */
function capacity(p: OfferPlan): number {
  return p.maxBusinesses == null ? Number.POSITIVE_INFINITY : p.maxBusinesses + (p.extraBusiness?.max ?? 0);
}

/**
 * Cheapest first for the businesses asked about (the plan plus the extra
 * businesses it needs). On a tie the larger plan wins (more businesses, then
 * more modules), then the tier order.
 */
function byPrice(businesses: number | undefined) {
  return (a: OfferPlan, b: OfferPlan): number =>
    monthlyPriceFor(a, businesses) - monthlyPriceFor(b, businesses) ||
    capacity(b) - capacity(a) ||
    b.moduleKeys.length - a.moduleKeys.length ||
    a.sortOrder - b.sortOrder;
}

function byTier(a: OfferPlan, b: OfferPlan): number {
  return a.sortOrder - b.sortOrder || effectiveMonthlyPrice(a) - effectiveMonthlyPrice(b);
}

/** Plans that satisfy the query, in tier order (for naming them in a sentence). */
export function plansFor<T extends OfferPlan>(plans: readonly T[], q: OfferQuery): T[] {
  return plans.filter((p) => covers(p, q)).sort(byTier);
}

/**
 * Plans that satisfy the query, cheapest first for `minBusinesses` (see
 * byPrice). Contact-sales plans (Franchise) have no price to compare and are
 * left out; callers that find nothing point to the meeting instead.
 */
export function plansByPrice<T extends OfferPlan>(plans: readonly T[], q: OfferQuery): T[] {
  return plans.filter((p) => !p.contactSales && covers(p, q)).sort(byPrice(q.minBusinesses));
}

/** The contact-sales plan (Franchise) among `plans`, if any. */
export function contactSalesPlan<T extends OfferPlan>(plans: readonly T[]): T | null {
  return plans.find((p) => p.contactSales) ?? null;
}

/**
 * Cheapest plan that satisfies the query, or null. Counts the extra businesses
 * a plan needs for `minBusinesses`, so it never recommends a smaller plan that
 * costs more once its extras are paid.
 */
export function cheapestPlanFor<T extends OfferPlan>(plans: readonly T[], q: OfferQuery): T | null {
  return plansByPrice(plans, q)[0] ?? null;
}

/**
 * The plan that fits what the owner uses (CLAUDE.md §15.2): the cheapest one
 * for their businesses that opens every module in `usedModules` a priced plan
 * has. The loyalty card, Pulse AI or AI analytics in use suggests Premium,
 * otherwise Standart. Null when no priced plan covers the businesses.
 */
export function suggestPlanFor<T extends OfferPlan>(
  plans: readonly T[],
  usedModules: readonly string[],
  minBusinesses?: number,
): T | null {
  const priced = plansByPrice(plans, { minBusinesses });
  const wanted = usedModules.filter((key) => priced.some((p) => planIncludes(p, key)));
  return priced.find((p) => wanted.every((key) => planIncludes(p, key))) ?? priced[0] ?? null;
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
  return formatMoney(monthlyPriceFor(p, businesses), p.tryPrices ? 'TRY' : 'USD', locale);
}

/** "₺249" / "$5". */
export function formatMoney(value: number, currency: 'TRY' | 'USD', locale: 'tr' | 'en'): string {
  if (currency === 'USD') return `$${value.toLocaleString('en-US')}`;
  return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    style: 'currency',
    currency: 'TRY',
    // "₺600" on the English page too (the default there is "TRY 600").
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/**
 * A monthly price that has both currencies (an extra business, an add-on
 * module): TL on the Turkish page, USD on the English one (TL when it has no
 * USD price), the same rule as the plan prices.
 */
export function formatMonthlyPrice(price: { monthlyTry: number; monthlyUsd: number | null }, locale: 'tr' | 'en'): string {
  if (locale === 'en' && price.monthlyUsd != null && price.monthlyUsd > 0) {
    return formatMoney(price.monthlyUsd, 'USD', locale);
  }
  return formatMoney(price.monthlyTry, 'TRY', locale);
}

/** "Standart ve Premium" / "Standard and Premium" — plan names joined for a sentence. */
export function joinPlanNames(names: readonly string[], locale: 'tr' | 'en'): string {
  if (names.length <= 1) return names[0] ?? '';
  const and = locale === 'tr' ? ' ve ' : ' and ';
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}
