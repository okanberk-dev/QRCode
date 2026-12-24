import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { addonOffersForPlan, heldAddons, type ModuleAddonRow } from '@/lib/module-addons';
import { paynkolayCheckoutHref } from './checkout-href';

/**
 * The `addons` block of /api/billing/summary and the Modüller page (CLAUDE.md
 * §15.2): the add-on modules an owner bought before single modules went off
 * sale. Pure (tests/module-addons.test.ts).
 *
 * `active`: what they pay for now (`past_due` too: a renewal in the grace
 * period keeps them). `removeHrefs`: the checkout for the same plan, cycle and
 * extra businesses without one of them, a new card payment whose unused days
 * carry over. Links exist only for the workspace OWNER with an active
 * card-paid subscription, and only when something is left to pay for (Genel
 * has no price of its own).
 */
export interface AddonsPayload {
  active: PlanModuleKey[];
  removeHrefs: Partial<Record<PlanModuleKey, string>>;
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
  plan: { id: string; priceTry: number; moduleKeys: readonly string[]; modulesManaged: boolean; paymentProvider: string | null } | null;
  rows: readonly ModuleAddonRow[];
  viewerIsOwner: boolean;
  /** Card-storage flag on: links go to the review page. */
  review: boolean;
  locale: 'tr' | 'en';
}

export function buildAddonsPayload({ sub, plan, rows, viewerIsOwner, review, locale }: AddonsPayloadInput): AddonsPayload {
  const active = sub?.subscriptionPlanId ? normalizeModuleKeys(heldAddons(sub, sub.subscriptionPlanId)) : [];
  const removeHrefs: AddonsPayload['removeHrefs'] = {};
  if (viewerIsOwner && sub?.status === 'active' && sub.source === 'paynkolay' && plan && sub.subscriptionPlanId === plan.id) {
    const extra = Math.max(0, sub.extraBusinesses ?? 0);
    const payable = addonOffersForPlan(plan, rows, active).map((o) => o.key);
    for (const key of active) {
      const modules = payable.filter((k) => k !== key);
      if (plan.priceTry <= 0 && extra === 0 && modules.length === 0) continue;
      removeHrefs[key] = paynkolayCheckoutHref({
        planId: plan.id,
        cycle: sub.billingCycle === 'yearly' ? 'yearly' : 'monthly',
        locale,
        extra,
        modules,
        review,
      });
    }
  }
  return { active, removeHrefs };
}
