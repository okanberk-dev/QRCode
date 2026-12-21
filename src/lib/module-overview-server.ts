import { prisma } from '@/lib/prisma';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import { getModuleAddonRows } from '@/lib/module-addons-server';
import { loadBillingFlags } from '@/lib/billing/flags';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { buildModuleOverview, type ModuleOverview, type ModuleOverviewRole } from '@/lib/module-overview';
import type { PanelActor } from '@/lib/auth';
import { isGoogleTenantAllowed } from '@/lib/gbp-access';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

/**
 * Server side of the "Modüller" overview (CLAUDE.md §5.2, §15.2): reads the
 * workspace owner's plan, subscription, businesses and the module prices, then
 * hands them to the pure `buildModuleOverview`. Used by
 * GET /api/billing/modules and the Modüller page (server hydration, §40.10).
 * No PII in the result: plan names, module keys, prices and links only.
 */

/** Panel actor → role on this page. Admin sessions only read (no buttons). */
export async function moduleOverviewRole(actor: PanelActor, ownerId: string): Promise<ModuleOverviewRole> {
  if (actor.role === 'team_member') {
    const email = actor.email?.toLowerCase().trim();
    if (!email) return 'viewer';
    const seat = await prisma.teamMember.findFirst({
      where: { email, ownerId, status: 'active' },
      select: { role: true },
    });
    return !seat || seat.role === 'viewer' ? 'viewer' : 'team';
  }
  if (actor.source === 'user' && actor.role === 'restaurant_owner' && actor.id === ownerId) return 'owner';
  return 'viewer';
}

async function activePlans(locale: 'tr' | 'en'): Promise<PublicPlan[]> {
  try {
    return await getActivePlans(locale);
  } catch (error) {
    console.error('[module-overview] plans lookup failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

const SWITCH_SELECT = Object.fromEntries(PLAN_MODULES.map((m) => [m.field, true])) as Record<
  (typeof PLAN_MODULES)[number]['field'],
  true
>;

export async function loadModuleOverview(params: {
  ownerId: string;
  role: ModuleOverviewRole;
  locale: 'tr' | 'en';
}): Promise<ModuleOverview> {
  const { ownerId, role, locale } = params;
  // One snapshot (§40.1); plans and add-on prices come from their own caches.
  const [user, subscription, businesses] = await prisma.$transaction([
    prisma.user.findUnique({
      where: { id: ownerId },
      select: { plan: true, trialEndsAt: true },
    }),
    prisma.billingSubscription.findUnique({
      where: { userId: ownerId },
      select: {
        plan: true,
        status: true,
        trialEndsAt: true,
        source: true,
        subscriptionPlanId: true,
        billingCycle: true,
        extraBusinesses: true,
        addonModules: true,
        subscriptionPlan: {
          select: {
            id: true,
            nameTr: true,
            nameEn: true,
            moduleKeys: true,
            modulesManaged: true,
            paymentProvider: true,
            isActive: true,
          },
        },
      },
    }),
    // Every business counts toward the plan's limit (src/lib/plan-limits.ts).
    prisma.restaurant.findMany({
      where: { userId: ownerId },
      select: { ...SWITCH_SELECT, isActive: true },
    }),
  ]);

  const [plans, addonRows, flags] = await Promise.all([
    activePlans(locale),
    getModuleAddonRows(),
    role === 'owner' ? loadBillingFlags() : Promise.resolve(null),
  ]);

  const tier = subscription?.subscriptionPlan ?? null;
  const switchOn = (b: (typeof businesses)[number], field: (typeof PLAN_MODULES)[number]['field']) =>
    (b as unknown as Record<string, boolean>)[field] === true;
  const enabledModules = PLAN_MODULES.filter((m) => businesses.some((b) => switchOn(b, m.field))).map((m) => m.key);
  // "Kullanılıyor": counted over the businesses in use (paused ones keep their old switches).
  const activeBusinesses = businesses.some((b) => b.isActive) ? businesses.filter((b) => b.isActive) : businesses;
  const coverageOn: Partial<Record<PlanModuleKey, number>> = {};
  for (const m of PLAN_MODULES) {
    const on = activeBusinesses.filter((b) => switchOn(b, m.field)).length;
    if (on > 0) coverageOn[m.key] = on;
  }
  const googleRepliesReady = coverageOn.googleReviews ? await isGoogleTenantAllowed(ownerId) : false;

  return buildModuleOverview({
    locale,
    role,
    user: user ? { plan: user.plan, trialEndsAt: user.trialEndsAt } : null,
    subscription: subscription
      ? {
          plan: subscription.plan,
          status: subscription.status,
          source: subscription.source,
          subscriptionPlanId: subscription.subscriptionPlanId,
          billingCycle: subscription.billingCycle,
          extraBusinesses: subscription.extraBusinesses,
          addonModules: subscription.addonModules,
          trialEndsAt: subscription.trialEndsAt,
        }
      : null,
    currentPlan: tier
      ? {
          id: tier.id,
          name: (locale === 'en' ? tier.nameEn : tier.nameTr) || tier.nameTr || tier.nameEn,
          moduleKeys: tier.moduleKeys,
          modulesManaged: tier.modulesManaged,
          paymentProvider: tier.paymentProvider,
          isActive: tier.isActive,
        }
      : null,
    plans,
    addonRows,
    ownedBusinesses: businesses.length,
    enabledModules,
    switchCoverage: { total: activeBusinesses.length, on: coverageOn },
    googleRepliesReady,
    // Same rule as /api/billing/summary: the review page when card storage is on.
    review: flags?.cardStorage ?? false,
  });
}
