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
  'id' | 'name' | 'moduleKeys' | 'maxBusinesses' | 'sortOrder' | 'priceMonthly' | 'tryPrices' | 'discount' | 'freeBase' | 'modulesManaged'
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

/** Business limit for a tie-break: no limit sorts as the largest plan. */
function capacity(p: OfferPlan): number {
  return p.maxBusinesses == null ? Number.POSITIVE_INFINITY : p.maxBusinesses + (p.extraBusiness?.max ?? 0);
}

/**
 * Cheapest first for the businesses asked about (the plan plus the extra
 * businesses it needs). Genel (the free base plan, 2026-12-14) costs only its
 * extra businesses; the module query leaves it out (it includes no module:
 * modules are add-ons, cheapestAddonRoute). On a tie the larger plan wins
 * (more businesses, then more modules), then the tier order.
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

/**
 * The free base plan (Genel, CLAUDE.md §15.2) among `plans`, if any: no own
 * price, every module bought one by one on top of it.
 */
export function freeBasePlan<T extends OfferPlan>(plans: readonly T[]): T | null {
  return plans.find((p) => p.freeBase === true && !p.contactSales) ?? null;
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

/** True when every plan satisfies the query (e.g. a core feature). */
export function inEveryPlan(plans: readonly OfferPlan[], q: OfferQuery): boolean {
  return plans.length > 0 && plans.every((p) => covers(p, q));
}

/**
 * Per-business plan (CLAUDE.md §15.2, 2026-12): the price covers one business
 * and every further business costs the same price, so surfaces print
 * "işletme başına" instead of a business count. Never true for a
 * contact-sales plan.
 */
export function isPerBusinessPlan(p: OfferPlan): boolean {
  if (p.contactSales || p.maxBusinesses !== 1) return false;
  const unit = extraMonthlyPrice(p);
  return unit > 0 && unit === effectiveMonthlyPrice(p);
}

/** Most businesses a plan covers by card (its own plus the extras); null = no limit. */
export function planBusinessCapacity(p: OfferPlan): number | null {
  return p.maxBusinesses == null ? null : p.maxBusinesses + (p.extraBusiness?.max ?? 0);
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

/**
 * Add-on module prices (src/lib/module-addons.ts `ModuleAddonOffer`): a
 * module a package does not include, bought monthly per owner account
 * (CLAUDE.md §5.2, §15.2). Only the fields these helpers need.
 */
export interface AddonPrice {
  key: string;
  monthlyTry: number;
  monthlyUsd: number | null;
}

/** "₺249" / "$5". */
export function formatMoney(value: number, currency: 'TRY' | 'USD', locale: 'tr' | 'en'): string {
  if (currency === 'USD') return `$${value.toLocaleString('en-US')}`;
  return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

/**
 * Monthly price of an add-on module in the page's currency: TL on the
 * Turkish page, USD on the English one (TL when it has no USD price), the
 * same rule as the plan prices.
 */
export function formatAddonPrice(price: Pick<AddonPrice, 'monthlyTry' | 'monthlyUsd'>, locale: 'tr' | 'en'): string {
  if (locale === 'en' && price.monthlyUsd != null && price.monthlyUsd > 0) {
    return formatMoney(price.monthlyUsd, 'USD', locale);
  }
  return formatMoney(price.monthlyTry, 'TRY', locale);
}

/** A plan that may sell add-ons: card-paid and deciding its modules (moduleKeys is empty otherwise). */
export type AddonPlan = OfferPlan & { paymentProvider?: string | null };

function sellsAddons(p: AddonPlan): boolean {
  // moduleKeys is empty for a plan that does not manage modules; Genel manages them with none included.
  return p.paymentProvider === 'paynkolay' && (p.modulesManaged === true || p.moduleKeys.length > 0);
}

/**
 * The module's add-on price on this plan, or null when the plan includes it,
 * cannot sell add-ons or the module is not sold.
 */
export function addonPriceOn(p: AddonPlan, module: string, prices: readonly AddonPrice[]): AddonPrice | null {
  if (!sellsAddons(p) || p.moduleKeys.includes(module)) return null;
  const price = prices.find((a) => a.key === module);
  return price && price.monthlyTry > 0 ? price : null;
}

/**
 * Cheapest plan that does not include `module` but can add it for a monthly
 * price (Genel + ₺249/ay), with that price. Covers `minBusinesses` the
 * same way plansFor does. Null when no plan sells it.
 */
export function cheapestAddonRoute<T extends AddonPlan>(
  plans: readonly T[],
  module: string,
  prices: readonly AddonPrice[],
  minBusinesses?: number,
): { plan: T; addon: AddonPrice } | null {
  for (const plan of plansByPrice(plans, { minBusinesses })) {
    const addon = addonPriceOn(plan, module, prices);
    if (addon) return { plan, addon };
  }
  return null;
}

/** "Büyüme ve Franchise" / "Growth and Franchise" — plan names joined for a sentence. */
export function joinPlanNames(names: readonly string[], locale: 'tr' | 'en'): string {
  if (names.length <= 1) return names[0] ?? '';
  const and = locale === 'tr' ? ' ve ' : ' and ';
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}
