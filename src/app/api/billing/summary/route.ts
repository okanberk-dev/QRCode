import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPanelActorFromRequest } from '@/lib/auth';
import { resolveOwnerUserId } from '@/lib/panel-access';
import { PLAN_QUOTA, PLAN_LABELS } from '@/lib/constants';
import { extraBusinessOffer, resolveBillingAmount, toAdminRow } from '@/lib/subscription-plans';
import { FREE_PLAN, FREE_TIER, freeTierCoveredBusinesses } from '@/lib/free-tier';
import { MODULE_SWITCH_SELECT, modulesOnInUse, normalizeModuleKeys } from '@/lib/plan-modules-catalog';
import { modulesPinnedOn } from '@/lib/module-overrides';

import { openRenewalFor } from '@/lib/billing/card-api';
import { loadBillingFlags } from '@/lib/billing/flags';
import { summaryPaymentMethod } from '@/lib/billing/owner-guard';
import { isRenewalState } from '@/lib/billing/renewal-policy';
import { withServerTiming } from '@/lib/server-timing';
import { buildAddonsPayload } from '@/lib/billing/addon-offers';
import { getModuleAddonRows } from '@/lib/module-addons-server';

export const dynamic = 'force-dynamic';

function trialDaysLeft(trialEndsAt: Date | null | undefined): number | null {
  if (!trialEndsAt) return null;
  const ms = trialEndsAt.getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

async function handleGET(req: NextRequest) {
  const actor = await getPanelActorFromRequest(req);
  if (!actor) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const userId = await resolveOwnerUserId(actor);
  if (!userId) {
    return NextResponse.json({ error: 'forbidden', hint: 'billing is workspace-scoped' }, { status: 403 });
  }

  // §40.1 — Supabase pooler connection_limit=1; aynı request içinde 3 paralel
  // read $transaction'a alındı (yeni: subscriptionPlan join'i de aynı pool slot'unda).
  const [user, subscription, restaurants] = await prisma.$transaction([
    prisma.user.findUnique({
      where: { id: userId },
      select: { plan: true, trialEndsAt: true, locale: true },
    }),
    prisma.billingSubscription.findUnique({
      where: { userId },
      select: {
        plan: true,
        status: true,
        renewsAt: true,
        trialEndsAt: true,
        amount: true,
        currency: true,
        billingCycle: true,
        subscriptionPlanId: true,
        source: true,
        cancelAtPeriodEnd: true,
        autoRenew: true,
        paymentBrand: true,
        paymentLast4: true,
        companyName: true,
        taxNumber: true,
        billingAddress: true,
        billingCity: true,
        subscriptionPlan: true,
        extraBusinesses: true,
        addonModules: true,
      },
    }),
    // Every business of the owner (the plan's business cap counts them all,
    // src/lib/plan-limits.ts) + whether its menu is published.
    prisma.restaurant.findMany({
      where: { userId },
      select: { id: true, menuPublished: true, isActive: true, moduleOverrides: true, ...MODULE_SWITCH_SELECT },
    }),
  ]);

  if (!user) return NextResponse.json({ error: 'user_not_found' }, { status: 404 });

  // BillingSubscription is source of truth once present; fall back to User.plan
  // for trial users who haven't hit checkout yet.
  // Free plan (CLAUDE.md §15.2): an ended trial or card period moved the owner to it.
  const isFree = user.plan === FREE_PLAN && subscription?.status !== 'active';
  const plan = isFree ? FREE_PLAN : subscription?.plan ?? user.plan ?? 'trial';
  const locale = user.locale === 'en' ? 'en' : 'tr';
  // §15.2 canonical billing label öncelik: gerçek tier ismi (Starter/Growth/Pro)
  // > legacy PLAN_LABELS bucket > raw plan key. Marketing pricing kartında
  // gözüken tier ismi ile owner kartı parity tutar.
  const tierName = subscription?.subscriptionPlan
    ? locale === 'en'
      ? subscription.subscriptionPlan.nameEn
      : subscription.subscriptionPlan.nameTr
    : null;
  const planLabel = isFree
    ? locale === 'en'
      ? FREE_TIER.nameEn
      : FREE_TIER.nameTr
    : tierName ?? PLAN_LABELS[plan]?.[locale] ?? plan;
  const renewsAt = subscription?.renewsAt ?? null;

  // §15.2 canonical amount — eğer subscription tier'a bağlıysa
  // resolveBillingAmount kanonik tutarı verir; admin `amount` field'ı doluysa
  // override olarak kullanılır (örn. sezonluk indirim).
  const tierRow = subscription?.subscriptionPlan ? toAdminRow(subscription.subscriptionPlan) : null;
  // A contact-sales plan (Franchise) has no list price: only the admin's amount is shown.
  const tierBilling = tierRow && subscription && !tierRow.contactSales
    ? resolveBillingAmount(
        tierRow,
        subscription.billingCycle === 'yearly' || subscription.billingCycle === 'monthly'
          ? subscription.billingCycle
          : null,
        subscription.currency === 'USD' ? 'USD' : 'TRY',
      )
    : null;
  const overrideAmount = subscription?.amount ? Number(subscription.amount) : null;
  // Display amount: admin override > tier-derived (cycle-aware) > null
  const displayAmount = overrideAmount ?? tierBilling?.amount ?? null;
  // Yıllık toplam — sadece tier bağlıysa hesaplanır; legacy `amount` override'da
  // owner cycle bilgisi olmadığı için yıllık toplam türetilemez (null).
  // A yearly card period stores what was paid (plan + extra businesses), so
  // the per-month line follows that amount, not the plan's base price.
  const yearlyTotal =
    subscription?.billingCycle === 'yearly' && overrideAmount != null
      ? overrideAmount
      : tierBilling?.amountYearlyTotal ?? null;

  // Prefer the subscription's own trial end (payment provider will set it
  // once checkout succeeds), fall back to the User's onboarding trial.
  const trialEnd = subscription?.trialEndsAt ?? user.trialEndsAt ?? null;
  const isTrial = plan === 'trial';

  // Usage: feedback rows this month across every restaurant of the owner,
  // plus what a smaller plan would turn off (plan modules, CLAUDE.md §5.2):
  // loyalty members, published menus, live surveys. One transaction (§40.1).
  const restaurantIds = restaurants.map((r) => r.id);
  const publishedMenus = restaurants.filter((r) => r.menuPublished).length;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [used, loyaltyMembers, activeSurveys] =
    restaurantIds.length === 0
      ? [0, 0, 0]
      : await prisma.$transaction([
          prisma.feedback.count({
            where: {
              restaurantId: { in: restaurantIds },
              createdAt: { gte: monthStart },
            },
          }),
          prisma.loyaltyMember.count({
            where: { program: { restaurantId: { in: restaurantIds } } },
          }),
          prisma.survey.count({
            where: { restaurantId: { in: restaurantIds }, isPublished: true, isActive: true },
          }),
        ]);

  const limit = PLAN_QUOTA[plan] ?? PLAN_QUOTA.trial;

  // Saved cards (billing spec §11.5): team-readable renewal state, never card data (D9). The panel asks
  // /api/billing/payment-method (owner only) for the saved card; the admin-entered card label (brand +
  // last4) goes to the owner only, never to a team member.
  const flags = await loadBillingFlags();
  const viewerIsOwner = actor.source === 'user' && actor.role === 'restaurant_owner' && actor.id === userId;
  const paymentMethod = summaryPaymentMethod(subscription ?? null, viewerIsOwner);
  // Paid add-on modules (CLAUDE.md §5.2): what is on and what the owner can buy.
  const addons = buildAddonsPayload({
    sub: isFree ? null : subscription ?? null,
    plan: tierRow,
    // past_due too: the plan picker prices a checkout that keeps the add-ons paid for in grace.
    rows:
      viewerIsOwner &&
      (subscription?.status === 'active' || subscription?.status === 'past_due') &&
      subscription.source === 'paynkolay'
        ? await getModuleAddonRows()
        : [],
    viewerIsOwner,
    review: flags.cardStorage,
    locale,
  });
  const openRenewal = flags.cardStorageIntent ? await openRenewalFor(prisma, userId, renewsAt) : null;
  const renewal =
    openRenewal && isRenewalState(openRenewal.state)
      ? {
          state: openRenewal.state,
          mode: openRenewal.mode === 'auto' ? 'auto' : 'reminder',
          periodEnd: openRenewal.periodEnd.toISOString(),
          nextAttemptAt: openRenewal.nextAttemptAt ? openRenewal.nextAttemptAt.toISOString() : null,
          graceEndsAt: openRenewal.graceEndsAt ? openRenewal.graceEndsAt.toISOString() : null,
          attempts: openRenewal.attempts,
          maxAttempts: openRenewal.maxAttempts,
          lastFailureKind: openRenewal.lastFailureKind === 'soft' || openRenewal.lastFailureKind === 'hard' ? openRenewal.lastFailureKind : null,
        }
      : null;

  return NextResponse.json(
    {
      plan,
      planLabel,
      // A trial is never "active": no row yet, or an admin-made trial row.
      status: isFree
        ? 'free'
        : isTrial && (!subscription || subscription.status === 'active')
          ? 'trial'
          : subscription?.status ?? (user.plan === 'expired' ? 'expired' : 'active'),
      // Free plan limits (src/lib/free-tier.ts): the businesses the owner kept, at least one; null on other plans.
      free: isFree ? { maxBusinesses: freeTierCoveredBusinesses(restaurantIds.length) } : null,
      trialDaysLeft: isTrial ? trialDaysLeft(trialEnd) : null,
      renewsAt: renewsAt ? renewsAt.toISOString() : null,
      quota: { used, limit },
      usage: {
        businessCount: restaurantIds.length,
        loyaltyMembers,
        publishedMenus,
        activeSurveys,
      },
      paymentMethod,
      // Pricing snapshot — Faz 2 owner-readonly billing card. Null when admin
      // hasn't seeded values yet; UI falls back to plan-derived label.
      // §15.2 canonical: `amount` admin override > tier-derived; UI yıllık
      // toplam göstermek için `yearlyTotal` field'ını kullanır (kanonik DB
      // değeri, rounding-safe).
      amount: displayAmount,
      yearlyTotal,
      currency: subscription?.currency ?? 'TRY',
      billingCycle: subscription?.billingCycle ?? null,
      subscriptionPlanId: subscription?.subscriptionPlanId ?? null,
      tier: tierRow
        ? {
            id: tierRow.id,
            name: tierName,
            isFeatured: tierRow.isFeatured,
            // null = no business cap.
            maxBusinesses: tierRow.maxBusinesses,
            // Empty when the plan does not manage modules (same rule as /api/plans).
            moduleKeys: tierRow.modulesManaged ? normalizeModuleKeys(tierRow.moduleKeys) : [],
            // Extra businesses on top of maxBusinesses (CLAUDE.md §15.2): the add-on and how many are paid for.
            extraBusiness: extraBusinessOffer(tierRow),
            // Contact-sales plan (Franchise): billed by an admin at a price agreed in a meeting.
            contactSales: tierRow.contactSales === true,
          }
        : null,
      extraBusinesses: isFree ? 0 : subscription?.extraBusinesses ?? 0,
      addons,
      // Modules switched on in the businesses in use right now (an admin can turn one on by hand).
      modulesOn: modulesOnInUse(restaurants),
      // Pinned on by an admin in every business where they are on: no plan turns them off.
      modulesPinned: modulesPinnedOn(restaurants),
      // §44 — 'paynkolay' = owner paid a period by card (UI shows
      // "Süreyi uzat"); 'manual' = admin-managed.
      source: subscription?.source ?? null,
      cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
      autoRenew: subscription?.autoRenew ?? false,
      renewal,
      cardStorage: flags.cardStorage,
      viewerIsOwner,
      // Billing address — never surface adminNotes (admin-only).
      billingAddress: subscription
        ? {
            companyName: subscription.companyName,
            taxNumber: subscription.taxNumber,
            address: subscription.billingAddress,
            city: subscription.billingCity,
          }
        : null,
    },
    {
      headers: {
        // Every /api/billing/* JSON response is private and never cached
        // (billing spec §6.2): a payment result must show up right away.
        'Cache-Control': 'private, no-store',
      },
    },
  );
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
