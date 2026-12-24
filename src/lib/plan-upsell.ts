/**
 * What to say when a plan module is off for a business (pure, client-safe;
 * tests/plan-upsell.test.ts). Used by `PlanLockedNotice` so every panel
 * surface names the same plan and price, and only when a plan really
 * unlocks the module:
 *
 * - `upgrade`   — the cheapest active plan that has the module and covers the
 *                 owner's businesses (paying applies the plan's modules to
 *                 every business, CLAUDE.md §5.2). Staff hours are in every
 *                 plan, so the cheapest one is named.
 * - `meeting`   — only a contact-sales plan (Franchise, CLAUDE.md §15.2) has
 *                 the module or covers the owner's businesses: no price, a
 *                 link to the meeting form (FRANCHISE_CONTACT_PATH).
 * - `contact`   — the owner's paid plan already includes the module (the
 *                 switch was turned off by hand), or no plan has it.
 * - `ask_owner` — team members cannot pay; the owner has to.
 * - `hidden`    — viewers see the read-only screen without a notice.
 */
import { isMembershipModule } from '@/lib/plan-modules-catalog';
import { cheapestPlanFor, formatPlanPrice, plansFor, type OfferPlan } from '@/lib/plan-offer';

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
  /** Add-on modules the owner already pays for (plan-context `activeAddons`). */
  activeAddons?: readonly string[];
}

export type ModuleLock =
  | { kind: 'none' }
  /** `price` covers all `businesses` of the owner. */
  | { kind: 'upgrade'; planId: string; planName: string; price: string; businesses: number }
  | { kind: 'meeting'; planName: string }
  | { kind: 'contact' }
  | { kind: 'ask_owner'; planName: string | null }
  | { kind: 'hidden' };

/**
 * True when the owner's current paid plan decides this module and has it on,
 * in the package or as an add-on they still pay for.
 */
function currentPlanIncludes(input: ModuleLockInput): boolean {
  const plan = input.ownerPlan;
  if (input.isTrial || !plan) return false;
  if (plan.status !== 'active') return false;
  if (isMembershipModule(input.module)) return true;
  if (!plan.modulesManaged) return false;
  return plan.moduleKeys.includes(input.module) || (input.activeAddons ?? []).includes(input.module);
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
  // No plan with a price fits (the module is only in Franchise, or the owner
  // has more businesses than a card plan covers): the contact-sales plan.
  const meeting =
    cheapest || currentPlanIncludes(input)
      ? null
      : (plansFor(input.plans, { module: input.module }).find(
          (p) => p.contactSales && p.id !== input.ownerPlan?.id,
        ) ?? null);

  if (input.role === 'team') return { kind: 'ask_owner', planName: offer?.name ?? meeting?.name ?? null };

  if (!offer) return meeting ? { kind: 'meeting', planName: meeting.name } : { kind: 'contact' };
  return {
    kind: 'upgrade',
    planId: offer.id,
    planName: offer.name,
    price: formatPlanPrice(offer, input.locale ?? 'tr', Math.max(1, input.ownedBusinesses)),
    businesses: Math.max(1, input.ownedBusinesses),
  };
}
