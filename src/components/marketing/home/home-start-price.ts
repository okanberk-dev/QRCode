import { cache } from 'react';
import { getActivePlans } from '@/lib/subscription-plans';
import { cheapestPlanFor, formatPlanPrice } from '@/lib/plan-offer';

/**
 * The cheapest plan's monthly price for the homepage's closing panel, formatted
 * for the page ("₺600" / "$12"; server only). Prices come from the active
 * plans, never from copy, so an admin price change shows up after the next
 * revalidation. Null when there are no plans or the database cannot be read
 * (the line is then left out).
 */
export const getHomeStartPrice = cache(async (locale: 'tr' | 'en'): Promise<string | null> => {
  try {
    const plans = await getActivePlans(locale);
    const first = cheapestPlanFor(plans, {});
    return first ? formatPlanPrice(first, locale) : null;
  } catch {
    return null;
  }
});
