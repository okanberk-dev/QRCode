/**
 * What to say when a plan module is off for a business (pure, client-safe;
 * tests/plan-upsell.test.ts). Used by `PlanLockedNotice` so every panel
 * surface names the same plan and price, and only when a plan really
 * unlocks the module:
 *
 * - `upgrade`   — the cheapest active plan that has the module and covers the
 *                 owner's businesses (paying applies the plan's modules to
 *                 every business, CLAUDE.md §5.2).
 * - `contact`   — the owner's paid plan already includes the module (the
 *                 switch was turned off by hand) or no plan has it.
 * - `ask_owner` — team members cannot pay; the owner has to.
 * - `hidden`    — viewers see the read-only screen without a notice.
 */
import { cheapestPlanFor, formatPlanPrice, type OfferPlan } from '@/lib/plan-offer';

export type UpsellRole = 'owner' | 'team' | 'viewer';

export interface OwnerPlanState {
  /** SubscriptionPlan id, when the subscription is linked to one. */
  id?: string | null;
  moduleKeys: readonly string[];
  modulesManaged: boolean;
  /** BillingSubscription.status ('active', 'expired', …). */
  status: string | null;
}

export interface ModuleLockInput {
  /** Plan module key (src/lib/plan-modules-catalog.ts). */
  module: string;
  /** The business switch for this module. */
  enabled: boolean;
  ownerPlan: OwnerPlanState | null;
  isTrial: boolean;
  plans: readonly OfferPlan[];
  /** Businesses the owner already has; the plan must cover them. */
  ownedBusinesses: number;
  role: UpsellRole;
  /** Price formatting; defaults to Turkish. */
  locale?: 'tr' | 'en';
}

export type ModuleLock =
  | { kind: 'none' }
  | { kind: 'upgrade'; planId: string; planName: string; price: string }
  | { kind: 'contact' }
  | { kind: 'ask_owner'; planName: string | null }
  | { kind: 'hidden' };

/** True when the owner's current paid plan decides this module and has it on. */
function currentPlanIncludes(input: ModuleLockInput): boolean {
  const plan = input.ownerPlan;
  if (input.isTrial || !plan) return false;
  return plan.status === 'active' && plan.modulesManaged && plan.moduleKeys.includes(input.module);
}

export function resolveModuleLock(input: ModuleLockInput): ModuleLock {
  if (input.enabled) return { kind: 'none' };
  if (input.role === 'viewer') return { kind: 'hidden' };

  const cheapest = currentPlanIncludes(input)
    ? null
    : cheapestPlanFor(input.plans, {
        module: input.module,
        minBusinesses: Math.max(1, input.ownedBusinesses),
      });
  // The cheapest one may be the plan the owner already pays for (a legacy plan
  // that does not manage modules): nothing to upgrade to then.
  const samePlan =
    !input.isTrial &&
    input.ownerPlan?.status === 'active' &&
    !!input.ownerPlan.id &&
    cheapest?.id === input.ownerPlan.id;
  const offer = samePlan ? null : cheapest;

  if (input.role === 'team') return { kind: 'ask_owner', planName: offer?.name ?? null };
  if (!offer) return { kind: 'contact' };
  return {
    kind: 'upgrade',
    planId: offer.id,
    planName: offer.name,
    // Includes the extra businesses the plan needs for the owner's businesses.
    price: formatPlanPrice(offer, input.locale ?? 'tr', Math.max(1, input.ownedBusinesses)),
  };
}
