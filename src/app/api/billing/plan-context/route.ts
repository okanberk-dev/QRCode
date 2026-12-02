import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { resolveOwnerUserId } from '@/lib/panel-access';
import { getActivePlans, type PublicPlan } from '@/lib/subscription-plans';
import type { UpsellRole } from '@/lib/plan-upsell';
import { withServerTiming } from '@/lib/server-timing';
import { buildAddonsPayload, type AddonsPayload } from '@/lib/billing/addon-offers';
import { loadBillingFlags } from '@/lib/billing/flags';
import { FREE_PLAN } from '@/lib/free-tier';
import { getModuleAddonRows } from '@/lib/module-addons-server';

/**
 * GET /api/billing/plan-context?locale=tr|en
 *
 * What the panel needs to explain a module that is off (`PlanLockedNotice`,
 * src/lib/plan-upsell.ts): the viewer's role, the workspace owner's plan and
 * business count, and the active plans for the locale. Team members get their
 * owner's plan. Admin sessions (no owner) get owner semantics with an empty
 * plan, never an error: the notice then falls back to the plan list.
 *
 * No PII: plan ids/names, module keys and counts only.
 */
export const dynamic = 'force-dynamic';

// No caching: the plan changes right after a card payment (same as /api/billing/summary).
const CACHE = 'private, no-store';

interface PlanContext {
  role: UpsellRole;
  isTrial: boolean;
  trialEndsAt: string | null;
  plan: { id: string; name: string; moduleKeys: string[]; modulesManaged: boolean; status: string } | null;
  ownedBusinesses: number;
  plans: PublicPlan[];
  /** Paid add-on modules (CLAUDE.md §5.2); offers only for the owner (src/lib/billing/addon-offers.ts). */
  addons: AddonsPayload;
}

async function activePlans(locale: 'tr' | 'en'): Promise<PublicPlan[]> {
  try {
    return await getActivePlans(locale);
  } catch (error) {
    console.error('[billing/plan-context] plans lookup failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

/** Team member seat role → upsell role (viewers see no notice). */
async function teamRole(email: string | null): Promise<UpsellRole> {
  const normalized = email?.toLowerCase().trim();
  if (!normalized) return 'viewer';
  const seat = await prisma.teamMember.findFirst({
    where: { email: normalized, status: 'active' },
    select: { role: true },
  });
  return seat?.role === 'viewer' || !seat ? 'viewer' : 'team';
}

async function handleGET(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const locale: 'tr' | 'en' = req.nextUrl.searchParams.get('locale') === 'en' ? 'en' : 'tr';
  const role: UpsellRole = actor.role === 'team_member' ? await teamRole(actor.email) : 'owner';
  const plans = await activePlans(locale);

  const body: PlanContext = {
    role,
    isTrial: false,
    trialEndsAt: null,
    plan: null,
    ownedBusinesses: 0,
    plans,
    addons: { active: [], offers: [], removeHrefs: {}, prices: [] },
  };

  const ownerId = await resolveOwnerUserId(actor);
  if (!ownerId) return NextResponse.json(body, { headers: { 'Cache-Control': CACHE } });

  try {
    const [user, subscription, ownedBusinesses] = await prisma.$transaction([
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
      prisma.restaurant.count({ where: { userId: ownerId } }),
    ]);

    // Same precedence as /api/billing/summary: the subscription row wins once
    // present, the user's onboarding trial otherwise.
    const planKey = subscription?.plan ?? user?.plan ?? 'trial';
    const trialEnd = subscription?.trialEndsAt ?? user?.trialEndsAt ?? null;
    const tier = subscription?.subscriptionPlan ?? null;

    body.isTrial = planKey === 'trial';
    body.trialEndsAt = body.isTrial && trialEnd ? trialEnd.toISOString() : null;
    body.ownedBusinesses = ownedBusinesses;
    body.plan = tier
      ? {
          id: tier.id,
          name: (locale === 'en' ? tier.nameEn : tier.nameTr) || tier.nameTr || tier.nameEn,
          moduleKeys: tier.moduleKeys,
          modulesManaged: tier.modulesManaged,
          status: subscription?.status ?? 'active',
        }
      : null;
    // Owner role only (an admin session also reads as 'owner' but is not the workspace owner).
    const viewerIsOwner = actor.source === 'user' && actor.role === 'restaurant_owner' && actor.id === ownerId;
    const sellable = viewerIsOwner && subscription?.status === 'active' && subscription.source === 'paynkolay';
    const priced =
      viewerIsOwner &&
      (subscription?.status === 'active' || subscription?.status === 'past_due') &&
      subscription.source === 'paynkolay';
    body.addons = buildAddonsPayload({
      // The free plan has no add-ons even if an old row is left behind.
      sub: user?.plan === FREE_PLAN && subscription?.status !== 'active' ? null : subscription ?? null,
      plan: tier,
      rows: priced ? await getModuleAddonRows() : [],
      viewerIsOwner,
      review: sellable ? (await loadBillingFlags()).cardStorage : false,
      locale,
    });
  } catch (error) {
    // Fail-soft: the notice still works from the plan list alone.
    console.error('[billing/plan-context] owner lookup failed', {
      ownerId,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  return NextResponse.json(body, { headers: { 'Cache-Control': CACHE } });
}

export const GET = withServerTiming(handleGET);
