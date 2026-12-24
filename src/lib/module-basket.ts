/**
 * The plan choice on the Modüller page and in the billing card (CLAUDE.md
 * §15.2): the paid plans side by side, each with one total for all of the
 * owner's businesses. Pure and client-safe; every amount comes from here
 * (tests/module-basket.test.ts) and the checkout recomputes it from the
 * database anyway.
 *
 * A plan covers one business; the ones beyond it are their own line, so a
 * ₺600 plan reads as a ₺2.100 payment for an owner with four businesses.
 */
import { extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import { effectiveMonthlyPrice, extrasNeeded, planIncludes, plansByPrice, suggestPlanFor, type OfferPlan } from '@/lib/plan-offer';
import { PLAN_MODULES, type PlanModuleKey } from '@/lib/plan-modules-catalog';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import type { PublicPlan } from '@/lib/subscription-plans';

type Locale = 'tr' | 'en';
export type BasketCycle = 'monthly' | 'yearly';

/** The plan fields a basket needs. */
export type BasketPlan = OfferPlan & Pick<PublicPlan, 'checkout' | 'paymentProvider' | 'description'> & { priceYearlyTotal?: number };

/** One plan the owner can choose. */
export interface BasketOption {
  planId: string;
  planName: string;
  /** One sentence from the plan row: who it is for. */
  description: string;
  /** The plan's own price in the basket's currency. */
  planMonthly: number;
  planYearly: number;
  /** Businesses the plan covers by itself (null = no limit). */
  included: number | null;
  /** Extra businesses in the payment and the monthly price of one. */
  extra: number;
  extraEach: number;
  /** What the card is charged in lira for all businesses, when the amounts above are in dollars. */
  lira: { monthly: number; yearly: number } | null;
  /** What the plan opens, staff hours included (catalogue order). */
  modules: PlanModuleKey[];
  /** On in the owner's businesses now and off on this plan. */
  turnsOff: PlanModuleKey[];
}

export interface ModuleBasket {
  /** Cheapest first; never empty. */
  options: BasketOption[];
  /** The plan the owner pays for now, else the one that fits what they use. */
  suggestedPlanId: string;
  /** The plan the owner pays for now, when it is among the options. */
  currentPlanId: string | null;
  /** One currency for every amount: TL, or USD on the English page when everything has a USD price. */
  currency: 'TRY' | 'USD';
  /** Businesses the payment covers. */
  businesses: number;
  cycle: BasketCycle;
  /** A card-paid period is running: the payment replaces it and its unused days carry over. */
  running: boolean;
  /** The trial is still running: the paid period starts when it ends. */
  afterTrial: boolean;
  /** Card storage on: the checkout opens the review page. */
  review: boolean;
}

export interface ModuleBasketInput {
  plans: readonly BasketPlan[];
  ownedBusinesses: number;
  /** Extra businesses the owner pays for now. */
  paidExtras?: number;
  /** The plan the owner pays for now by card. */
  currentPlanId?: string | null;
  /** Modules the owner uses (src/lib/module-usage.ts): decides the suggestion. */
  usedModules?: readonly string[];
  /** Modules on now that a plan without them would turn off. */
  modulesOn?: readonly string[];
  cycle?: BasketCycle;
  running: boolean;
  afterTrial: boolean;
  review: boolean;
  locale: Locale;
}

/** The plans this owner can pay for by card, or null when there is none (Franchise, a meeting). */
export function buildModuleBasket(input: ModuleBasketInput): ModuleBasket | null {
  const { locale } = input;
  const businesses = Math.max(1, input.ownedBusinesses, 1 + (input.paidExtras ?? 0));
  const plans = plansByPrice(
    input.plans.filter((p) => p.paymentProvider === 'paynkolay' && !!p.checkout?.monthlyTry),
    { minBusinesses: businesses },
    // The card is charged in lira: extras without a lira price cannot be paid for.
  ).filter((p) => !extrasNeeded(p, businesses) || p.extraBusiness?.tryMonthly != null);
  if (plans.length === 0) return null;

  const usd =
    locale === 'en' &&
    plans.every(
      (p) =>
        !p.tryPrices &&
        effectiveMonthlyPrice(p) > 0 &&
        (!extrasNeeded(p, businesses) || (p.extraBusiness?.usdMonthly ?? 0) > 0),
    );
  const options = plans.map((p): BasketOption => {
    const extra = extrasNeeded(p, businesses) ?? 0;
    const monthly = usd ? effectiveMonthlyPrice(p) : (p.checkout?.monthlyTry ?? 0);
    const extraLira = extra * (p.extraBusiness?.tryMonthly ?? 0);
    return {
      planId: p.id,
      planName: p.name,
      description: p.description,
      planMonthly: monthly,
      planYearly: (usd ? p.priceYearlyTotal : p.checkout?.yearlyTry) ?? monthly * 10,
      included: p.maxBusinesses ?? null,
      extra,
      extraEach: extra > 0 ? ((usd ? p.extraBusiness?.usdMonthly : p.extraBusiness?.tryMonthly) ?? 0) : 0,
      lira: usd
        ? {
            monthly: (p.checkout?.monthlyTry ?? 0) + extraLira,
            yearly: (p.checkout?.yearlyTry ?? 0) + extraBusinessYearlyPrice(extraLira),
          }
        : null,
      modules: PLAN_MODULES.filter((m) => planIncludes(p, m.key)).map((m) => m.key),
      turnsOff: PLAN_MODULES.filter((m) => input.modulesOn?.includes(m.key) && !planIncludes(p, m.key)).map((m) => m.key),
    };
  });
  const currentPlanId = options.find((o) => o.planId === input.currentPlanId)?.planId ?? null;
  return {
    options,
    suggestedPlanId: currentPlanId ?? suggestPlanFor(plans, input.usedModules ?? [], businesses)?.id ?? options[0].planId,
    currentPlanId,
    currency: usd ? 'USD' : 'TRY',
    businesses,
    cycle: input.cycle ?? 'monthly',
    running: input.running,
    afterTrial: input.afterTrial,
    review: input.review,
  };
}

export interface BasketLine {
  kind: 'plan' | 'extra';
  /** Amount for the chosen cycle. */
  amount: number;
}

export interface BasketSummary {
  option: BasketOption;
  lines: BasketLine[];
  /** What is charged for the chosen cycle. */
  total: number;
  /** Different from what the owner pays now (always true before a first payment). */
  changed: boolean;
  /** The checkout, or null when this is what the owner already pays for. */
  href: string | null;
}

/** Amounts, total and checkout link for the chosen plan and cycle. */
export function basketSummary(basket: ModuleBasket, planId: string, cycle: BasketCycle, locale: Locale): BasketSummary {
  const option = basket.options.find((o) => o.planId === planId) ?? basket.options[0];
  const yearly = cycle === 'yearly';
  const lines: BasketLine[] = [{ kind: 'plan', amount: yearly ? option.planYearly : option.planMonthly }];
  if (option.extra > 0) {
    lines.push({
      kind: 'extra',
      amount: option.extra * (yearly ? extraBusinessYearlyPrice(option.extraEach) : option.extraEach),
    });
  }
  const changed = !(basket.running && option.planId === basket.currentPlanId && cycle === basket.cycle);
  return {
    option,
    lines,
    total: lines.reduce((sum, l) => sum + l.amount, 0),
    changed,
    href: changed
      ? paynkolayCheckoutHref({ planId: option.planId, cycle, locale, extra: option.extra, review: basket.review })
      : null,
  };
}

/**
 * Months a yearly payment gives on top of the ones paid for (12 for the price
 * of 10 → 2), when that holds for every plan; null when it does not.
 */
export function yearlyFreeMonths(basket: ModuleBasket, locale: Locale): number | null {
  const months = basket.options.map((o) => {
    const monthly = basketSummary(basket, o.planId, 'monthly', locale).total;
    return 12 - basketSummary(basket, o.planId, 'yearly', locale).total / monthly;
  });
  return Number.isInteger(months[0]) && months[0] > 0 && months.every((m) => m === months[0]) ? months[0] : null;
}
