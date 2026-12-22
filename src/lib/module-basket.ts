/**
 * The basket on the Modüller page (CLAUDE.md §15.2): the owner picks the
 * modules they want and pays once. Pure and client-safe; the page keeps the
 * selection, every amount comes from here (tests/module-basket.test.ts) and
 * the checkout recomputes it from the database anyway.
 *
 * Genel has no price of its own, so a payment is the picked modules plus the
 * businesses Genel does not cover. The basket shows both lines: that is why a
 * ₺249 module is a ₺1.746 payment for an owner with four businesses.
 */
import { addonOffersForPlan, addonYearlyPrice, type ModuleAddonRow } from '@/lib/module-addons';
import { extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import { effectiveMonthlyPrice, extrasNeeded, type AddonPlan } from '@/lib/plan-offer';
import { normalizeModuleKeys, type PlanModuleKey } from '@/lib/plan-modules-catalog';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import type { PublicPlan } from '@/lib/subscription-plans';

type Locale = 'tr' | 'en';
export type BasketCycle = 'monthly' | 'yearly';

/** The plan fields a basket needs. */
export type BasketPlan = AddonPlan & Pick<PublicPlan, 'checkout'> & { priceYearlyTotal?: number };

export interface ModuleBasketItem {
  key: PlanModuleKey;
  /** Monthly price in the basket's currency. */
  monthly: number;
}

export interface ModuleBasket {
  planId: string;
  planName: string;
  /** One currency for every amount: TL, or USD on the English page when everything has a USD price. */
  currency: 'TRY' | 'USD';
  /** The plan's own price; 0 on Genel. */
  planMonthly: number;
  planYearly: number;
  /** Businesses the plan covers by itself (null = no limit). */
  included: number | null;
  /** Extra businesses in the payment and the monthly price of one. */
  extra: number;
  extraEach: number;
  items: ModuleBasketItem[];
  /** Add-ons the owner pays for now and can keep: picked at the start. */
  held: PlanModuleKey[];
  cycle: BasketCycle;
  /** A card-paid period is running: the payment replaces it and its unused days carry over. */
  running: boolean;
  /** The trial is still running: the paid period starts when it ends. */
  afterTrial: boolean;
  /** Card storage on: the checkout opens the review page. */
  review: boolean;
}

export interface ModuleBasketInput {
  plan: BasketPlan;
  rows: readonly ModuleAddonRow[];
  ownedBusinesses: number;
  /** Extra businesses the owner pays for now. */
  paidExtras?: number;
  held?: readonly string[];
  cycle?: BasketCycle;
  running: boolean;
  afterTrial: boolean;
  review: boolean;
  locale: Locale;
}

/** The basket for one plan, or null when the plan cannot sell modules to this owner by card. */
export function buildModuleBasket(input: ModuleBasketInput): ModuleBasket | null {
  const { plan, locale } = input;
  if (plan.contactSales || plan.paymentProvider !== 'paynkolay' || !plan.checkout) return null;
  const needed = extrasNeeded(plan, Math.max(1, input.ownedBusinesses));
  // More businesses than the plan can cover: Franchise, a meeting.
  if (needed == null) return null;
  const offers = addonOffersForPlan(
    { moduleKeys: plan.moduleKeys, modulesManaged: plan.modulesManaged === true, paymentProvider: plan.paymentProvider },
    input.rows,
  );
  if (offers.length === 0) return null;

  const extra = Math.min(Math.max(needed, input.paidExtras ?? 0), Math.max(needed, plan.extraBusiness?.max ?? 0));
  const extraTry = plan.extraBusiness?.tryMonthly ?? null;
  const extraUsd = plan.extraBusiness?.usdMonthly ?? null;
  // The card is charged in lira: without a lira price for the extras there is nothing to sell.
  if (extra > 0 && extraTry == null) return null;

  const usd =
    locale === 'en' &&
    !plan.tryPrices &&
    offers.every((o) => o.monthlyUsd != null && o.monthlyUsd > 0) &&
    (extra === 0 || (extraUsd != null && extraUsd > 0));
  const planMonthly = plan.freeBase
    ? 0
    : usd
      ? effectiveMonthlyPrice(plan)
      : plan.tryPrices?.monthly ?? plan.checkout.monthlyTry ?? 0;
  const planYearly = plan.freeBase
    ? 0
    : usd
      ? plan.priceYearlyTotal ?? planMonthly * 10
      : plan.tryPrices?.yearlyTotal ?? plan.checkout.yearlyTry ?? planMonthly * 10;

  const sellable = new Set(offers.map((o) => o.key));
  return {
    planId: plan.id,
    planName: plan.name,
    currency: usd ? 'USD' : 'TRY',
    planMonthly,
    planYearly,
    included: plan.maxBusinesses ?? null,
    extra,
    extraEach: extra > 0 ? (usd ? extraUsd! : extraTry!) : 0,
    items: offers.map((o) => ({ key: o.key, monthly: usd ? o.monthlyUsd! : o.monthlyTry })),
    held: normalizeModuleKeys([...(input.held ?? [])]).filter((k) => sellable.has(k)),
    cycle: input.cycle ?? 'monthly',
    running: input.running,
    afterTrial: input.afterTrial,
    review: input.review,
  };
}

export interface BasketLine {
  id: string;
  kind: 'plan' | 'module' | 'extra';
  /** Module key for a module line. */
  key?: PlanModuleKey;
  /** Amount for the chosen cycle. */
  amount: number;
}

export interface BasketSummary {
  lines: BasketLine[];
  /** What is charged for the chosen cycle. */
  total: number;
  /** Different from what the owner pays now (always true before a first payment). */
  changed: boolean;
  /** The checkout, or null when there is nothing to pay. */
  href: string | null;
}

/** Amounts, total and checkout link for a selection. */
export function basketSummary(
  basket: ModuleBasket,
  selected: readonly string[],
  cycle: BasketCycle,
  locale: Locale,
): BasketSummary {
  const picked = basket.items.filter((i) => selected.includes(i.key));
  const yearly = cycle === 'yearly';
  const lines: BasketLine[] = [];
  const planAmount = yearly ? basket.planYearly : basket.planMonthly;
  if (planAmount > 0) lines.push({ id: 'plan', kind: 'plan', amount: planAmount });
  for (const item of picked) {
    lines.push({ id: item.key, kind: 'module', key: item.key, amount: yearly ? addonYearlyPrice(item.monthly) : item.monthly });
  }
  // On Genel the businesses the owner already has stay open for free: without a module there is nothing to pay.
  const nothing = planAmount === 0 && picked.length === 0;
  if (!nothing && basket.extra > 0) {
    const each = yearly ? extraBusinessYearlyPrice(basket.extraEach) : basket.extraEach;
    lines.push({ id: 'extra', kind: 'extra', amount: basket.extra * each });
  }
  const total = lines.reduce((sum, l) => sum + l.amount, 0);
  const same =
    basket.running &&
    cycle === basket.cycle &&
    picked.length === basket.held.length &&
    picked.every((i) => basket.held.includes(i.key));
  return {
    lines,
    total,
    changed: !same,
    href:
      total > 0 && !same
        ? paynkolayCheckoutHref({
            planId: basket.planId,
            cycle,
            locale,
            extra: basket.extra,
            modules: picked.map((i) => i.key),
            review: basket.review,
          })
        : null,
  };
}

/** What yearly billing saves on this selection, in months (10 months are charged); 0 when nothing is picked. */
export function yearlySaving(basket: ModuleBasket, selected: readonly string[], locale: Locale): number {
  const monthly = basketSummary(basket, selected, 'monthly', locale).total;
  const yearly = basketSummary(basket, selected, 'yearly', locale).total;
  return Math.max(0, monthly * 12 - yearly);
}
