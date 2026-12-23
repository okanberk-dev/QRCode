/**
 * What to say when a plan module is off for a business (pure, client-safe;
 * tests/plan-upsell.test.ts). Used by `PlanLockedNotice` so every panel
 * surface names the same plan and price, and only when a plan really
 * unlocks the module:
 *
 * - `add_module` — the owner pays for a package by card and the module is
 *                 sold as an add-on (`/api/billing/plan-context` `addons.offers`,
 *                 CLAUDE.md §5.2, §15.2): buy just this module; the cheapest
 *                 plan that includes it is named as the other way.
 * - `upgrade`   — the cheapest active plan that has the module and covers the
 *                 owner's businesses (paying applies the plan's modules to
 *                 every business, CLAUDE.md §5.2).
 * - `meeting`   — only a contact-sales plan (Franchise, CLAUDE.md §15.2) has
 *                 the module or covers the owner's businesses: no price, a
 *                 link to the meeting form (FRANCHISE_CONTACT_PATH).
 * - `membership` — a module that comes with every paid membership (staff
 *                 hours, MEMBERSHIP_MODULES) and the owner has none: any
 *                 module on the Modüller page opens it.
 * - `contact`   — the owner's paid plan already includes the module (the
 *                 switch was turned off by hand), no plan has it, or Genel
 *                 sells it alone (the notice then puts the Modüller buy
 *                 route first, src/components/dashboard/plan/module-notes.ts).
 * - `ask_owner` — team members cannot pay; the owner has to.
 * - `hidden`    — viewers see the read-only screen without a notice.
 */
import { isMembershipModule } from '@/lib/plan-modules-catalog';
import {
  cheapestPlanFor,
  formatAddonPrice,
  freeBasePlan,
  formatPlanPrice,
  plansFor,
  type AddonPrice,
  type OfferPlan,
} from '@/lib/plan-offer';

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
  /**
   * Add-on modules the owner can buy now, each with its checkout link
   * (plan-context `addons.offers`; empty for team members, trials and
   * accounts without a card-paid package).
   */
  addonOffers?: readonly AddonOfferLink[];
  /** Add-on modules the owner already pays for (plan-context `addons.active`). */
  activeAddons?: readonly string[];
}

/** One add-on module offer with its checkout link. */
export interface AddonOfferLink extends AddonPrice {
  href: string;
}

export type ModuleLock =
  | { kind: 'none' }
  | { kind: 'add_module'; href: string; price: string; planName: string | null; planPrice: string | null }
  | { kind: 'upgrade'; planId: string; planName: string; price: string }
  | { kind: 'meeting'; planName: string }
  | { kind: 'membership' }
  | { kind: 'contact' }
  | { kind: 'ask_owner'; planName: string | null }
  | { kind: 'hidden' };

/**
 * True when the owner's current paid plan decides this module and has it on,
 * in the package or as an add-on they pay for.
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
  if (isMembershipModule(input.module) && !currentPlanIncludes(input)) {
    return input.role === 'team' ? { kind: 'ask_owner', planName: null } : { kind: 'membership' };
  }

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
  // Genel (the free base plan, CLAUDE.md §15.2) sells every module but Google
  // replies one by one: the panel's buy route (Modüller, src/lib/module-overview.ts)
  // is the answer, not a Franchise meeting.
  const sellsAlone =
    !cheapest && !currentPlanIncludes(input) && input.module !== 'googleReviews' && !!freeBasePlan(input.plans);
  // No plan with a price fits (the module is only in Franchise, or the owner
  // has more businesses than a card plan covers): the contact-sales plan.
  const meeting =
    cheapest || currentPlanIncludes(input) || sellsAlone
      ? null
      : (plansFor(input.plans, { module: input.module }).find(
          (p) => p.contactSales && p.id !== input.ownerPlan?.id,
        ) ?? null);

  if (input.role === 'team') return { kind: 'ask_owner', planName: offer?.name ?? meeting?.name ?? null };

  const locale = input.locale ?? 'tr';
  const businesses = Math.max(1, input.ownedBusinesses);
  // Buying only this module is the smaller step: offered first when the
  // owner's card-paid package can take it (the server builds the offers).
  const addon = currentPlanIncludes(input)
    ? null
    : (input.addonOffers ?? []).find((o) => o.key === input.module && o.monthlyTry > 0 && !!o.href);
  if (addon) {
    return {
      kind: 'add_module',
      href: addon.href,
      price: formatAddonPrice(addon, locale),
      planName: offer?.name ?? null,
      planPrice: offer ? formatPlanPrice(offer, locale, businesses) : null,
    };
  }

  if (!offer) return meeting ? { kind: 'meeting', planName: meeting.name } : { kind: 'contact' };
  return {
    kind: 'upgrade',
    planId: offer.id,
    planName: offer.name,
    // Includes the extra businesses the plan needs for the owner's businesses.
    price: formatPlanPrice(offer, locale, businesses),
  };
}
