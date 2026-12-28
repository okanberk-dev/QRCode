import { NextRequest, NextResponse } from 'next/server';
import { verifyJwt } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { accountStanding } from '@/lib/account-status';
import { modulesClosingOn } from '@/lib/module-overrides';
import { MODULE_SWITCH_SELECT, type PlanModuleKey } from '@/lib/plan-modules-catalog';

// Stage 83 §38.163 — lightweight auth probe for marketing surface.
//
// Marketing layout/navbar/footer used to read `cookies()` server-side which
// pinned the entire `[locale]/*` tree to dynamic rendering (CLAUDE.md §38.159
// + §38.103). This endpoint shifts auth detection to a client-side probe so
// the marketing surface can ship as ISR (`revalidate=N`) and hit Vercel CDN
// edge cache for anonymous traffic (≥90% of cold marketing visits).
//
// Contract:
//   - Returns 200 always (NEVER 401) — fail-soft for anonymous users so
//     marketing components don't surface noisy console errors.
//   - `isLoggedIn: false` when neither user_token nor admin_token verifies.
//   - `source: 'user' | 'admin' | null` — UI components decide which CTA
//     to show (e.g. mobile bottom nav center FAB: Panel vs Try-Free).
//   - `account` (user source only): role, plan, trial end and the number of
//     businesses the owner has. The pricing cards use it to send a signed-in
//     owner to card checkout instead of the trial sign-up (which would loop
//     register → dashboard → pricing) and to grey out plans that cover fewer
//     businesses than the owner already has (same count as the checkout route).
//     For an owner paying by card (active PayNKolay subscription) it also
//     carries the plan id and the extra businesses they pay for, so the
//     pricing stepper starts their own plan at those extras and "continue"
//     never drops a paid extra by itself (same rule as the panel's plan
//     choice, buildModuleBasket in src/lib/module-basket.ts).
//     `modulesOn`: the modules on in the owner's businesses that a plan
//     without them turns off, so the cards can say so before a payment.
//   - Cache-Control: `private, no-store` — the plan changes right after a
//     card payment, so the answer must not be reused.
//
// Security: PII-free (no email, no name); only the auth state. The cookie
// itself is the source of truth — this endpoint is just the client-side
// readout. force-dynamic intentional: per-cookie response, not cacheable
// at the CDN edge.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const userToken = req.cookies.get('user_token')?.value;
  const adminToken = req.cookies.get('admin_token')?.value;

  let source: 'user' | 'admin' | null = null;
  let userId: string | null = null;

  if (userToken) {
    const payload = await verifyJwt(userToken);
    if (payload && typeof payload.userId === 'string') {
      source = 'user';
      userId = payload.userId;
    }
  }

  if (!source && adminToken) {
    const payload = await verifyJwt(adminToken);
    if (payload && typeof payload.role === 'string') {
      source = 'admin';
    }
  }

  let account: {
    role: string;
    plan: string;
    trialEndsAt: string | null;
    businessCount: number;
    currentPlanId: string | null;
    extraBusinesses: number;
    contract: boolean;
    modulesOn: PlanModuleKey[];
  } | null = null;
  if (userId) {
    try {
      const [user, businesses, sub] = await prisma.$transaction([
        prisma.user.findUnique({
          where: { id: userId },
          select: { role: true, plan: true, trialEndsAt: true },
        }),
        prisma.restaurant.findMany({
          where: { userId },
          select: { ...MODULE_SWITCH_SELECT, isActive: true, moduleOverrides: true },
        }),
        prisma.billingSubscription.findUnique({
          where: { userId },
          select: { plan: true, source: true, status: true, subscriptionPlanId: true, trialEndsAt: true, extraBusinesses: true },
        }),
      ]);
      if (user) {
        // Only a running card period: a manual, admin-billed plan is not sold by card.
        const card = sub && sub.source === 'paynkolay' && sub.status === 'active' ? sub : null;
        account = {
          role: user.role,
          plan: user.plan,
          trialEndsAt: user.trialEndsAt ? user.trialEndsAt.toISOString() : null,
          businessCount: businesses.length,
          currentPlanId: card?.subscriptionPlanId ?? null,
          extraBusinesses: card ? Math.max(0, card.extraBusinesses ?? 0) : 0,
          // A card payment would replace the period our team already invoiced.
          contract: sub?.status === 'active' && accountStanding({ user, subscription: sub }).status === 'contract',
          modulesOn: modulesClosingOn(businesses, []),
        };
      }
    } catch (error) {
      // Fail-soft: the auth state alone still answers the navbar.
      console.error('[auth/me] account lookup failed', {
        userId,
        error: error instanceof Error ? error.name : 'unknown',
      });
    }
  }

  return NextResponse.json(
    {
      isLoggedIn: source !== null,
      source,
      account,
    },
    {
      headers: {
        // Per-cookie response cannot be shared across users → `private`.
        // no-store: the plan changes right after a card payment.
        'Cache-Control': 'private, no-store',
      },
    },
  );
}
