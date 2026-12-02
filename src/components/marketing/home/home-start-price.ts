import { cache } from 'react';
import { getActivePlans } from '@/lib/subscription-plans';
import { addonPriceOn, cheapestPlanFor, formatPlanPrice } from '@/lib/plan-offer';
import { moduleAddonPrices } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';

/**
 * The "plans start at …" line under the homepage's closing CTA (server only).
 * Prices come from the active plans and the add-on table, never from copy, so
 * an admin price change shows up after the next revalidation. Null when there
 * are no plans or the database cannot be read (the line is then left out).
 */
export interface HomeStartPrice {
  /** Cheapest plan's monthly price, formatted for the page ("₺499" / "$10"). */
  price: string;
  /** True when at least one plan can add a module it does not include. */
  addons: boolean;
}

export const getHomeStartPrice = cache(async (locale: 'tr' | 'en'): Promise<HomeStartPrice | null> => {
  try {
    const plans = await getActivePlans(locale);
    const first = cheapestPlanFor(plans, {});
    if (!first) return null;
    const prices = moduleAddonPrices(await getModuleAddonRows());
    const addons = plans.some((plan) => prices.some((a) => addonPriceOn(plan, a.key, prices) != null));
    return { price: formatPlanPrice(first, locale), addons };
  } catch {
    return null;
  }
});
