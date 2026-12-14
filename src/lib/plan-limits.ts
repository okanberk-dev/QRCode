import { prisma } from '@/lib/prisma';
import { FREE_PLAN, FREE_TIER, freeTierCoveredBusinesses } from '@/lib/free-tier';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { SELF_SERVE_MAX_BUSINESSES, isFreeBasePlanRow } from '@/lib/plan-catalog';

/**
 * Business limits per plan (CLAUDE.md §15.2 "Paket stratejisi").
 *
 * `SubscriptionPlan.maxBusinesses` caps how many businesses an owner with an
 * active subscription on that plan may have. Owners on a trial, on a manual
 * plan without a linked tier, or on a plan with no limit are not capped.
 * Admins can always add businesses; existing businesses are never removed.
 */

export interface OwnerBusinessLimit {
  /** Businesses covered now: the plan's limit plus the extra businesses paid for. */
  maxBusinesses: number;
  planNameTr: string;
  planNameEn: string;
  /** True on the free plan (src/lib/free-tier.ts). */
  isFree: boolean;
  /**
   * The paid plan can still take extra businesses (CLAUDE.md §15.2): checkout
   * link parameters and the price of one more. Null on the free plan or when
   * the plan has no add-on left.
   */
  extra: {
    planId: string;
    cycle: 'monthly' | 'yearly';
    next: number;
    tryMonthly: number | null;
    usdMonthly: number | null;
    /** The owner's current add-on modules: the checkout keeps them (src/lib/module-addons.ts). */
    modules: string[];
  } | null;
}

/** Pure check (tests/plan-limits.test.ts). */
export function isBusinessLimitReached(currentCount: number, maxBusinesses: number | null | undefined): boolean {
  if (maxBusinesses == null || !Number.isFinite(maxBusinesses) || maxBusinesses <= 0) return false;
  return currentCount >= maxBusinesses;
}

/** Rows getOwnerBusinessLimit reads (also the input of the pure ownerBusinessLimitFrom). */
export interface OwnerBusinessLimitRows {
  sub: {
    status: string;
    source: string | null;
    billingCycle: string | null;
    extraBusinesses: number | null;
    /** Paid add-on modules (optional for older callers). */
    addonModules?: string[] | null;
    subscriptionPlan: {
      id: string;
      maxBusinesses: number | null;
      nameTr: string;
      nameEn: string;
      paymentProvider: string | null;
      priceTry: number;
      priceUsd?: number | null;
      modulesManaged?: boolean | null;
      contactSales?: boolean | null;
      maxExtraBusinesses: number | null;
      extraBusinessPriceTry: number | null;
      extraBusinessPriceUsd: number | null;
    } | null;
  } | null;
  userPlan: string | null;
  /**
   * The owner's businesses now. On the free plan every business they already
   * have stays covered (freeTierCoveredBusinesses); adding one more means
   * paying for all of them beyond the one Genel includes, the checkout's plan
   * size rule. Optional for older callers (0).
   */
  businessCount?: number;
  /**
   * The active free base plan (Genel, CLAUDE.md §15.2), when one exists: a
   * free-plan owner adds a business by paying for it on this plan.
   */
  freeBasePlan?: {
    id: string;
    maxBusinesses: number | null;
    maxExtraBusinesses: number | null;
    extraBusinessPriceTry: number | null;
    extraBusinessPriceUsd: number | null;
  } | null;
}

/**
 * Pure part of getOwnerBusinessLimit (tests/review-fixes-billing.test.ts).
 *
 * The "add a business" offer is built only when the card checkout can sell
 * it, the same rule as the billing card (canAddExtraBusiness + paidByCard):
 * - the subscription is paid by card (`source = 'paynkolay'`). A manual,
 *   admin-billed subscription gets no offer: the card checkout would treat
 *   the extra as a plan change and drop the days the admin already invoiced;
 * - the plan is sold by card with a TL price, and the extra business has a TL
 *   price. A USD-only extra price cannot be charged (paynkolayCheckoutAmounts
 *   refuses it), so the link would always fail.
 */
export function ownerBusinessLimitFrom({ sub, userPlan, businessCount = 0, freeBasePlan }: OwnerBusinessLimitRows): OwnerBusinessLimit | null {
  const plan = sub?.subscriptionPlan;
  if (sub && sub.status === 'active' && plan && plan.maxBusinesses != null && plan.maxBusinesses > 0) {
    const extras = Math.max(0, sub.extraBusinesses ?? 0);
    const room = (plan.maxExtraBusinesses ?? 0) - extras;
    const sellable =
      sub.source === 'paynkolay' &&
      plan.paymentProvider === 'paynkolay' &&
      (plan.priceTry > 0 || isFreeBasePlanRow(plan)) &&
      (plan.extraBusinessPriceTry ?? 0) > 0;
    return {
      maxBusinesses: plan.maxBusinesses + extras,
      planNameTr: plan.nameTr,
      planNameEn: plan.nameEn,
      isFree: false,
      extra:
        room > 0 && sellable
          ? {
              planId: plan.id,
              cycle: sub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
              next: extras + 1,
              tryMonthly: plan.extraBusinessPriceTry ?? null,
              usdMonthly: plan.extraBusinessPriceUsd ?? null,
              modules: normalizeModuleKeys(sub.addonModules ?? []),
            }
          : null,
    };
  }
  if (userPlan === FREE_PLAN) {
    // Genel (the free plan): the businesses the owner has stay free; one more is a
    // card payment on the free base plan for every business beyond the included one.
    const base = freeBasePlan;
    const covered = freeTierCoveredBusinesses(businessCount);
    const next = covered + 1 - FREE_TIER.maxBusinesses;
    const canAdd =
      !!base &&
      (base.maxBusinesses ?? 0) === FREE_TIER.maxBusinesses &&
      next <= (base.maxExtraBusinesses ?? 0) &&
      (base.extraBusinessPriceTry ?? 0) > 0;
    return {
      maxBusinesses: covered,
      planNameTr: FREE_TIER.nameTr,
      planNameEn: FREE_TIER.nameEn,
      isFree: true,
      extra:
        canAdd && base
          ? {
              planId: base.id,
              cycle: 'monthly',
              next,
              tryMonthly: base.extraBusinessPriceTry ?? null,
              usdMonthly: base.extraBusinessPriceUsd ?? null,
              modules: [],
            }
          : null,
    };
  }
  return null;
}

/**
 * Owner's business cap; null = no cap (trial, manual plan without a tier, a
 * plan without a limit). Active plan: the plan's limit plus the extra
 * businesses paid for. Free plan: the businesses the owner already has (at least one).
 */
export async function getOwnerBusinessLimit(ownerUserId: string): Promise<OwnerBusinessLimit | null> {
  const [sub, user, freeBasePlan, businessCount] = await Promise.all([
    prisma.billingSubscription.findUnique({
      where: { userId: ownerUserId },
      select: {
        status: true,
        source: true,
        billingCycle: true,
        extraBusinesses: true,
        addonModules: true,
        subscriptionPlan: {
          select: {
            id: true,
            maxBusinesses: true,
            nameTr: true,
            nameEn: true,
            paymentProvider: true,
            priceTry: true,
            priceUsd: true,
            modulesManaged: true,
            contactSales: true,
            maxExtraBusinesses: true,
            extraBusinessPriceTry: true,
            extraBusinessPriceUsd: true,
          },
        },
      },
    }),
    prisma.user.findUnique({ where: { id: ownerUserId }, select: { plan: true } }),
    findFreeBasePlan(),
    ownerBusinessCount(ownerUserId),
  ]);
  return ownerBusinessLimitFrom({ sub, userPlan: user?.plan ?? null, businessCount, freeBasePlan });
}

/**
 * The active free base plan (Genel): a card plan with no own price that
 * manages modules (src/lib/plan-catalog.ts isFreeBasePlanRow). Null when the
 * admin has none.
 */
export async function findFreeBasePlan(): Promise<{
  id: string;
  maxBusinesses: number | null;
  maxExtraBusinesses: number | null;
  extraBusinessPriceTry: number | null;
  extraBusinessPriceUsd: number | null;
} | null> {
  return prisma.subscriptionPlan.findFirst({
    where: {
      isActive: true,
      priceTry: 0,
      paymentProvider: 'paynkolay',
      modulesManaged: true,
      contactSales: false,
      OR: [{ priceUsd: null }, { priceUsd: 0 }],
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    select: { id: true, maxBusinesses: true, maxExtraBusinesses: true, extraBusinessPriceTry: true, extraBusinessPriceUsd: true },
  });
}

/**
 * Plan data a rewrite (the admin "Önerilen yapıyı uygula" seed) may write
 * without breaking subscribers who pay for extra businesses: they renew with
 * the same number (CLAUDE.md §15.2), so the cap never drops below `inUse` (the
 * largest `extraBusinesses` of an active or past_due subscription on the plan)
 * and a missing TL price never replaces the current one. Same rule as the
 * plan PATCH (`PLAN_EXTRAS_IN_USE`), applied by keeping the value instead of
 * refusing.
 */
export function keepExtraBusinessesInUse<
  T extends { maxExtraBusinesses: number | null; extraBusinessPriceTry: number | null },
>(data: T, inUse: number): T | Omit<T, 'extraBusinessPriceTry'> {
  if (!(inUse > 0)) return data;
  const next = { ...data, maxExtraBusinesses: Math.max(data.maxExtraBusinesses ?? 0, inUse) };
  if (next.extraBusinessPriceTry != null) return next;
  const keepPrice: Partial<typeof next> = { ...next };
  delete keepPrice.extraBusinessPriceTry;
  return keepPrice as Omit<T, 'extraBusinessPriceTry'>;
}

/** Checkout link that adds one extra business to the owner's plan, or null. */
export function extraBusinessCheckoutHref(limit: OwnerBusinessLimit, locale: 'tr' | 'en'): string | null {
  if (!limit.extra) return null;
  return paynkolayCheckoutHref({
    planId: limit.extra.planId,
    cycle: limit.extra.cycle,
    locale,
    extra: limit.extra.next,
    modules: limit.extra.modules,
  });
}

export function ownerBusinessCount(ownerUserId: string): Promise<number> {
  return prisma.restaurant.count({ where: { userId: ownerUserId } });
}

/** Message for the PLAN_BUSINESS_LIMIT error (owner panel + API). */
export function businessLimitMessage(limit: OwnerBusinessLimit, locale: 'tr' | 'en' = 'tr'): string {
  if (limit.isFree) {
    const price = limit.extra?.tryMonthly ?? null;
    const extras = limit.extra?.next ?? 1;
    // An owner who kept several businesses on Genel pays for each business beyond the included one.
    const kept = limit.maxBusinesses > FREE_TIER.maxBusinesses;
    if (locale === 'en') {
      const lead = kept
        ? 'Your businesses stay free on the General plan, which includes one business.'
        : 'The General plan covers one business for free.';
      if (!price) {
        return limit.maxBusinesses >= SELF_SERVE_MAX_BUSINESSES
          ? `${lead} For more businesses, book a Franchise meeting from the contact page.`
          : `${lead} Write to us to add another.`;
      }
      return extras > 1
        ? `${lead} To add a new one, pay by card for ${extras} extra businesses: ${(price * extras).toLocaleString('en-US')} TL a month.`
        : `${lead} Add another for ${price.toLocaleString('en-US')} TL a month, paid by card.`;
    }
    const lead = kept
      ? 'İşletmeleriniz Genel pakette ücretsiz kalır; Genel paket bir işletmeyi kapsar.'
      : 'Genel paket bir işletmeyi ücretsiz kapsar.';
    if (!price) {
      return limit.maxBusinesses >= SELF_SERVE_MAX_BUSINESSES
        ? `${lead} Daha fazla işletme için iletişim sayfasından Franchise görüşmesi planlayın.`
        : `${lead} Yeni işletme eklemek için bize yazın.`;
    }
    return extras > 1
      ? `${lead} Yeni işletme eklemek için ${extras} ek işletmeyi kartla ödersiniz: aylık ${(price * extras).toLocaleString('tr-TR')} TL.`
      : `${lead} Yeni işletmeyi aylık ${price.toLocaleString('tr-TR')} TL ile kartla ekleyebilirsiniz.`;
  }
  // The add-on is paid by card in lira (the offer exists only for card plans
  // with a TL price). Adding one starts a new period; unused days carry over.
  const extraPrice = limit.extra?.tryMonthly ?? null;
  const tl = extraPrice ? extraPrice.toLocaleString('tr-TR') : null;
  // At the card limit (per-business plans stop at SELF_SERVE_MAX_BUSINESSES):
  // more businesses go through the Franchise meeting, not an upgrade.
  const atCardLimit = !limit.extra && limit.maxBusinesses >= SELF_SERVE_MAX_BUSINESSES;
  if (locale === 'en') {
    const base = `Your ${limit.planNameEn} plan covers ${limit.maxBusinesses} ${limit.maxBusinesses === 1 ? 'business' : 'businesses'}.`;
    if (atCardLimit) return `${base} For more businesses, book a Franchise meeting from the contact page.`;
    return limit.extra
      ? `${base} Add one more business${tl ? ` (${tl} TL a month each)` : ''}: a new period starts and your unused days carry over.`
      : `${base} Choose how many businesses you need on the pricing page and pay by card, or write to us.`;
  }
  const base = `${limit.planNameTr} paketiniz ${limit.maxBusinesses} işletmeyi kapsıyor.`;
  if (atCardLimit) return `${base} Daha fazla işletme için iletişim sayfasından Franchise görüşmesi planlayın.`;
  return limit.extra
    ? `${base} İşletme ekleyebilirsiniz${tl ? ` (işletme başına aylık ${tl} TL)` : ''}: yeni dönem başlar, kullanmadığınız günler aktarılır.`
    : `${base} Fiyatlar sayfasında işletme sayınızı seçip kartla ödeyebilir ya da bize yazabilirsiniz.`;
}
