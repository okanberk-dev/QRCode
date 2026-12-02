import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { addonOffersForPlan, moduleAddonPrices, type ModuleAddonOffer, type ModuleAddonRow } from '@/lib/module-addons';
import { paynkolayCheckoutHref } from './checkout-href';

/**
 * The `addons` block of /api/billing/summary and /api/billing/plan-context
 * (CLAUDE.md §5.2): the owner's current add-on modules and what they can buy.
 * Pure (tests/module-addons.test.ts).
 *
 * Offers exist only for the workspace OWNER with an active card-paid
 * (`source = 'paynkolay'`) subscription on a plan that manages modules and is
 * sold by card. Trial, free plan, manual (admin-billed) subscriptions, team
 * members and admins get no offers. Each offer's `href` is the checkout for the
 * current plan, cycle and extra businesses plus the current add-ons and that
 * module: a new card payment; the running period's unused days carry over.
 * `removeHrefs` drops one active add-on the same way. `prices` lists every
 * module on sale (the active add-ons too) so the plan picker can price a
 * checkout that keeps them.
 *
 * `active` covers `past_due` too: the owner still pays for those add-ons in the
 * grace period, so a renewal from the picker or /pricing must keep them. Offers
 * and remove links stay limited to an `active` subscription.
 */
export interface AddonsPayload {
  active: PlanModuleKey[];
  offers: Array<ModuleAddonOffer & { href: string }>;
  /** Checkout that keeps everything but drops this add-on (owner only). */
  removeHrefs: Partial<Record<PlanModuleKey, string>>;
  /** TL price of every module on sale (empty when no rows were loaded). */
  prices: Array<{ key: PlanModuleKey; monthlyTry: number; yearlyTry: number }>;
}

export interface AddonsPayloadInput {
  sub: {
    status: string;
    source: string | null;
    subscriptionPlanId: string | null;
    billingCycle: string | null;
    extraBusinesses: number | null;
    addonModules: readonly string[] | null;
  } | null;
  plan: { id: string; moduleKeys: readonly string[]; modulesManaged: boolean; paymentProvider: string | null; isActive?: boolean } | null;
  rows: readonly ModuleAddonRow[];
  viewerIsOwner: boolean;
  /** Card-storage flag on: links go to the review page. */
  review: boolean;
  locale: 'tr' | 'en';
}

export function buildAddonsPayload(input: AddonsPayloadInput): AddonsPayload {
  const { sub, plan } = input;
  const subActive = !!sub && sub.status === 'active';
  const held = !!sub && (sub.status === 'active' || sub.status === 'past_due');
  const active = held ? normalizeModuleKeys(sub?.addonModules ?? []) : [];
  const prices = moduleAddonPrices(input.rows).map(({ key, monthlyTry, yearlyTry }) => ({ key, monthlyTry, yearlyTry }));
  const empty: AddonsPayload = { active, offers: [], removeHrefs: {}, prices };
  if (!input.viewerIsOwner || !sub || !subActive || sub.source !== 'paynkolay' || !plan) return empty;
  if (plan.isActive === false || sub.subscriptionPlanId !== plan.id) return empty;
  const sellable = addonOffersForPlan(plan, input.rows);
  if (sellable.length === 0 && active.length === 0) return empty;
  const cycle: 'monthly' | 'yearly' = sub.billingCycle === 'yearly' ? 'yearly' : 'monthly';
  const extra = Math.max(0, sub.extraBusinesses ?? 0);
  // Only add-ons that are still for sale are kept in a new checkout (the checkout drops the rest anyway).
  const kept = active.filter((k) => sellable.some((o) => o.key === k));
  const href = (modules: readonly string[]) =>
    paynkolayCheckoutHref({ planId: plan.id, cycle, locale: input.locale, extra, modules: normalizeModuleKeys(modules), review: input.review });
  const offers = sellable.filter((o) => !active.includes(o.key)).map((o) => ({ ...o, href: href([...kept, o.key]) }));
  const removeHrefs: AddonsPayload['removeHrefs'] = {};
  for (const key of active) removeHrefs[key] = href(kept.filter((k) => k !== key));
  return { active, offers, removeHrefs, prices };
}
