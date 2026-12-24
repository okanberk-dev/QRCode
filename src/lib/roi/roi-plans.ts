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
import { plansFor, type OfferPlan } from '@/lib/plan-offer';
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
 * The calculator estimates the time Pulse AI drafts save, so it compares with
 * the plans that include them, cheapest first; every priced plan when none does.
 */
export function roiPlanOptions(plans: readonly OfferPlan[], locale: RoiLocale): RoiPlanOption[] {
  const priced = plansFor(plans, {}).filter((p) => !p.contactSales);
  const withAi = priced.filter((p) => p.moduleKeys.includes('pulseAi'));
  return (withAi.length > 0 ? withAi : priced).flatMap((p) => {
    const price = monthlyPriceIn(p, locale);
    return price != null && price > 0 ? [{ id: p.id, name: p.name, priceMonthly: price }] : [];
  });
}
