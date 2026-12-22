import { cache } from 'react';
import { getActivePlans } from '@/lib/subscription-plans';
import { cheapestPlanFor, formatPlanPrice } from '@/lib/plan-offer';

/**
 * What an account costs after the trial, for the homepage's closing panel
 * (server only). Prices come from the active plans, never from copy, so
 * an admin price change shows up after the next revalidation. Null when there
 * are no plans or the database cannot be read (the line is then left out).
 */
export interface HomeStartPrice {
  /** Cheapest plan's monthly price, formatted for the page ("₺499" / "$10"). */
  price: string;
  /** The cheapest plan is the free base plan (Genel, CLAUDE.md §15.2). */
  free: boolean;
}

export const getHomeStartPrice = cache(async (locale: 'tr' | 'en'): Promise<HomeStartPrice | null> => {
  try {
    const plans = await getActivePlans(locale);
    const first = cheapestPlanFor(plans, {});
    if (!first) return null;
    return { price: formatPlanPrice(first, locale), free: first.freeBase === true };
  } catch {
    return null;
  }
});
