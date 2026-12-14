/**
 * Plans the /roi calculator compares against (client-safe, no Prisma). The
 * page and /api/roi/save both build the list from `getActivePlans(locale)`,
 * so the report uses the same plan price the visitor saw.
 *
 * Price per locale (roi-model `roiCurrency`): on the Turkish page the monthly
 * TL price the card is charged (`PublicPlan.tryPrices.monthly`, discount and
 * VAT included); plans without a TL price are left out there. On the English
 * page the monthly USD list price with any active discount applied. Plans are
 * priced per business (CLAUDE.md §15.2), and the calculator estimates one
 * business, so the plan price is the price of one business. Contact-sales
 * plans (Franchise) have no price and are left out.
 */
import { addonPriceOn, freeBasePlan, plansFor, type AddonPlan, type AddonPrice, type OfferPlan } from '@/lib/plan-offer';
import { roiCurrency, type RoiLocale } from './roi-model';

/** A plan as the calculator needs it. */
export interface RoiPlanOption {
  id: string;
  name: string;
  /** Monthly price in the page currency (TL on tr, USD on en). */
  priceMonthly: number;
}

function monthlyPriceIn(plan: OfferPlan, locale: RoiLocale): number | null {
  if (roiCurrency(locale) === 'TRY') return plan.tryPrices ? plan.tryPrices.monthly : null;
  return plan.discount?.active && plan.discount.discountedMonthly < plan.priceMonthly
    ? plan.discount.discountedMonthly
    : plan.priceMonthly;
}

/**
 * Pulse AI drafts are a module (CLAUDE.md §15.2 "Modüler fiyat"): on the free
 * Genel plan they cost the Pulse AI module price, so the calculator compares
 * against "Genel + Pulse AI" (id = the Genel plan id). Plans that include the
 * module are listed too, cheapest tier first. When neither exists (modules
 * not managed), every plan is offered. `addonPrices` = moduleAddonPrices(rows),
 * the same list on the page and in /api/roi/save.
 */
export function roiPlanOptions(
  plans: readonly OfferPlan[],
  locale: RoiLocale,
  addonPrices: readonly AddonPrice[] = [],
): RoiPlanOption[] {
  const options: RoiPlanOption[] = [];
  const base = freeBasePlan(plans);
  const pulse = base ? addonPriceOn(base as AddonPlan, 'pulseAi', addonPrices) : null;
  if (base && pulse) {
    const price = roiCurrency(locale) === 'TRY' ? pulse.monthlyTry : pulse.monthlyUsd ?? null;
    if (price != null && Number.isFinite(price) && price > 0) {
      options.push({ id: base.id, name: `${base.name} + Pulse AI`, priceMonthly: price });
    }
  }
  const withAi = plansFor(plans, { module: 'pulseAi' }).filter((p) => !p.contactSales);
  const pool = withAi.length > 0 || options.length > 0 ? withAi : plansFor(plans, {});
  for (const p of pool) {
    if (p.contactSales) continue;
    const price = monthlyPriceIn(p, locale);
    if (price === null || !Number.isFinite(price) || price < 0) continue;
    options.push({ id: p.id, name: p.name, priceMonthly: price });
  }
  return options;
}
