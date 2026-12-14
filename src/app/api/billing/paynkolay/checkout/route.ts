import { NextRequest, NextResponse } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { getPanelActorFromRequest } from '@/lib/auth';
import { loadCardVaultDeps } from '@/lib/billing/card-vault';
import { interstitialHeaders, renderCheckoutInterstitial } from '@/lib/billing/checkout-interstitial';
import { checkoutPostCore, parseCheckoutForm, parseExtraBusinessesParam } from '@/lib/billing/checkout-post';
import { loadBillingFlags, loadHostedPaymentEnvCheck } from '@/lib/billing/flags';
import { allowedBillingOrigins, billingFormOriginOk } from '@/lib/billing/owner-guard';
import { safeError } from '@/lib/billing/redact';
import { checkoutIpBlockKey } from '@/lib/billing/return-flow';
import { getTrustedClientIp } from '@/lib/client-ip';
import { prisma } from '@/lib/prisma';
import { planCheckoutAllowed } from '@/lib/billing/plan-availability';
import { isBlocked, rateLimit } from '@/lib/rate-limit';
import { isRecaptchaServerConfigured } from '@/lib/recaptcha';
import { SITE_URL } from '@/lib/site';
import { planLapse } from '@/lib/workspace-access';
import { buildHostedCheckout, getPaynkolayConfig } from '@/lib/payment/paynkolay';
import { clampExtraBusinesses, paynkolayCheckoutAmounts, toAdminRow } from '@/lib/subscription-plans';
import { planChangeCreditDays, planChangePeriodStart } from '@/lib/billing/paynkolay-billing';
import { withServerTiming } from '@/lib/server-timing';
import { addonModulesMonthlyTry, addonOffersForPlan, clampAddonModules, parseAddonModulesParam, sameAddonModules } from '@/lib/module-addons';
import { getModuleAddonRows } from '@/lib/module-addons-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * PayNKolay checkout (CLAUDE.md §44, billing spec §8.4).
 *
 * GET  ?planId=…&cycle=monthly|yearly&locale=tr — the links on /pricing and
 *      in the plan picker. With saved cards on (PAYNKOLAY_CARD_STORAGE) it
 *      303s to the review page (`/billing/{locale}/checkout`), where the owner
 *      can choose to save the card. Otherwise it is the original one-step
 *      flow: a pending BillingPayment and the hand-off page.
 * POST — the review page's form (checkoutPostCore): card-testing controls,
 *      card-save consent, owner_paying lock, then the hand-off page.
 *
 * The amount always comes from the plan in the database. The hand-off page
 * carries its own hash-based CSP (the site CSP is not applied to this path,
 * next.config.ts, because Chrome checks form-action on the 3D Secure
 * redirect chain).
 */

function htmlResponse(html: string): NextResponse {
  return new NextResponse(html, { status: 200, headers: interstitialHeaders() });
}

function seeOther(path: string): NextResponse {
  const res = NextResponse.redirect(new URL(path, SITE_URL), 303);
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'no-referrer');
  return res;
}

async function handleGET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const locale = sp.get('locale') === 'en' ? 'en' : 'tr';
  // SITE_URL, not req.url: behind the self-host proxy req.url is the
  // container's own origin (https://localhost:3000), which the browser
  // cannot reach. The return route builds its redirects the same way.
  const accountUrl = (status: string) =>
    new URL(`/${locale}/dashboard/account?section=billing&payment=${status}`, SITE_URL);
  const planId = (sp.get('planId') || '').trim();
  const cycle = sp.get('cycle') === 'yearly' ? 'yearly' : 'monthly';
  // Extra businesses on top of the plan (CLAUDE.md §15.2); clamped to the plan's maximum below.
  const extraParam = sp.get('extra');
  // Paid add-on modules (CLAUDE.md §5.2); only modules the plan really sells are charged (below).
  const modulesParam = sp.get('modules');

  const flags = await loadBillingFlags();
  if (flags.cardStorage) {
    // Saved cards: the review page shows the order, the save option and its consent before the hand-off.
    const qs = new URLSearchParams({ cycle });
    if (/^[A-Za-z0-9_-]{1,64}$/.test(planId)) qs.set('planId', planId);
    const extraN = parseExtraBusinessesParam(extraParam);
    if (extraN > 0) qs.set('extra', String(extraN));
    const modulesN = parseAddonModulesParam(modulesParam);
    if (modulesN.length > 0) qs.set('modules', modulesN.join(','));
    return seeOther(`/billing/${locale}/checkout?${qs.toString()}`);
  }

  const actor = await getPanelActorFromRequest(req);
  if (!actor) {
    // Signed out: most visitors here are new, so sign-up with this exact
    // checkout (plan + cycle) as `next`; the sign-up page links to sign-in
    // with the same `next`. Same-origin path only (src/lib/safe-next.ts).
    const next = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return NextResponse.redirect(
      new URL(`/${locale}/auth/register?next=${encodeURIComponent(next)}`, SITE_URL),
    );
  }
  // Workspace owner only — team members and admins cannot pay for a workspace.
  if (actor.source !== 'user' || actor.role !== 'restaurant_owner') {
    return NextResponse.redirect(accountUrl('owner_only'));
  }
  // A lapsed owner cannot open the panel (the layout sends them to /pricing
  // and the `payment` reason would be lost), so refusals go to /pricing.
  const ownerState = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { plan: true, trialEndsAt: true },
  });
  // `lapsed` decides only where refusals go: an owner already moved to the
  // free plan (src/lib/free-tier-server.ts) is not lapsed and uses the panel.
  const lapsed = ownerState ? planLapse(ownerState, new Date()) : null;
  const refuseUrl = (status: string) =>
    lapsed
      ? new URL(`/${locale}/pricing?${lapsed === 'trial' ? 'trial' : 'plan'}=expired&payment=${status}`, SITE_URL)
      : accountUrl(status);
  const cfg = getPaynkolayConfig();
  if (!cfg) return NextResponse.redirect(refuseUrl('unavailable'));

  const limit = await rateLimit(`paynkolay:checkout:${actor.id}`, 10, 10 * 60 * 1000);
  if (!limit.allowed) return NextResponse.redirect(refuseUrl('rate_limited'));

  // D18: no payment row of an environment the database refuses (a test deployment pointed at the
  // production database, or a database bound to the other environment) is ever created.
  const envCheck = await loadHostedPaymentEnvCheck(cfg.env);
  if (!envCheck.ok) {
    Sentry.captureMessage('billing: checkout refused, PayNKolay environment does not match the database binding', {
      level: 'error',
      fingerprint: ['billing-env-mismatch'],
      tags: { billing: 'checkout' },
      extra: { reason: envCheck.reason },
    });
    return NextResponse.redirect(refuseUrl('unavailable'));
  }

  if (!/^[A-Za-z0-9_-]{1,64}$/.test(planId)) return NextResponse.redirect(refuseUrl('unavailable'));

  const row = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  // A plan taken off sale stays payable for its own subscribers (renewal at their price).
  const ownSub = row && !row.isActive
    ? await prisma.billingSubscription.findUnique({ where: { userId: actor.id }, select: { subscriptionPlanId: true, status: true } })
    : null;
  if (!row || !planCheckoutAllowed(row, ownSub)) return NextResponse.redirect(refuseUrl('unavailable'));
  const adminRow = toAdminRow(row);
  const extraBusinesses = clampExtraBusinesses(adminRow, extraParam);
  // A plan (with its extra businesses) smaller than the businesses the owner
  // already has would leave them over the limit right after paying (§15.2).
  if (row.maxBusinesses != null && row.maxBusinesses > 0) {
    const owned = await prisma.restaurant.count({ where: { userId: actor.id } });
    if (owned > row.maxBusinesses + extraBusinesses) return NextResponse.redirect(refuseUrl('plan_too_small'));
  }
  // Prices come from the module_addons rows, never from the request.
  const addonOffers = addonOffersForPlan(adminRow, await getModuleAddonRows());
  const addonModules = clampAddonModules(addonOffers, modulesParam);
  const amounts = paynkolayCheckoutAmounts(adminRow, extraBusinesses, addonModulesMonthlyTry(addonOffers, addonModules));
  const amountTry = cycle === 'yearly' ? amounts?.yearlyTry : amounts?.monthlyTry;
  if (!amountTry) return NextResponse.redirect(refuseUrl('unavailable'));

  const payment = await prisma.billingPayment.create({
    data: {
      userId: actor.id,
      subscriptionPlanId: row.id,
      billingCycle: cycle,
      amountMinor: Math.round(amountTry * 100),
      locale,
      // Binds the row to its PayNKolay environment (billing spec D18).
      providerEnv: cfg.env,
      extraBusinesses,
      addonModules,
    },
    select: { id: true, amountMinor: true },
  });

  // Plan change while a card period is running: show the days that carry over
  // (display only; settlement computes them again with the same function).
  const now = new Date();
  const current = await prisma.billingSubscription.findUnique({
    where: { userId: actor.id },
    select: {
      source: true,
      status: true,
      renewsAt: true,
      amount: true,
      currency: true,
      billingCycle: true,
      subscriptionPlanId: true,
      extraBusinesses: true,
      addonModules: true,
    },
  });
  const isChange =
    !!current &&
    (current.subscriptionPlanId !== row.id ||
      (current.extraBusinesses ?? 0) !== extraBusinesses ||
      !sameAddonModules(current.addonModules, addonModules));
  const creditInput = {
    current: current ? { ...current, amount: current.amount == null ? null : Number(current.amount) } : null,
    newAmount: amountTry,
    newCycle: cycle,
    now,
    trialEndsAt: ownerState?.trialEndsAt ?? null,
  } as const;
  // Same start as settlement: a change made while the trial end is ahead starts at the trial end (plus the days).
  const creditDays = isChange ? planChangeCreditDays(creditInput) : 0;
  const creditStart = creditDays > 0 ? planChangePeriodStart(ownerState?.trialEndsAt, creditDays, now) : null;

  const returnUrl = `${SITE_URL}/api/billing/paynkolay/return`;
  const { action, fields } = buildHostedCheckout(cfg, {
    clientRefCode: payment.id,
    amountMinor: payment.amountMinor,
    successUrl: returnUrl,
    failUrl: returnUrl,
    buyerIp: getTrustedClientIp(req.headers),
  });

  return htmlResponse(
    renderCheckoutInterstitial({
      action,
      fields,
      locale,
      summary: {
        planName: locale === 'en' ? row.nameEn : row.nameTr,
        cycle,
        amountMinor: payment.amountMinor,
        saveCard: false,
        autoRenewFrom: null,
        intent: 'new',
        extraBusinesses,
        addonModules,
        credit: creditStart ? { days: creditDays, startsAt: creditStart } : null,
      },
      backUrl: `/${locale}/dashboard/account?section=billing`,
    }),
  );
}

export async function POST(req: NextRequest) {
  const contentType = req.headers.get('content-type') ?? '';
  let form: FormData | null = null;
  if (contentType.startsWith('application/x-www-form-urlencoded') || contentType.startsWith('multipart/form-data')) {
    try {
      form = await req.formData();
    } catch {
      form = null;
    }
  }
  const read = (name: string) => {
    const value = form?.get(name);
    return typeof value === 'string' ? value.slice(0, 256) : null;
  };
  const parsed = parseCheckoutForm(read);
  if (!form) return seeOther(`/billing/${parsed.locale}/checkout?error=unavailable`);

  const flags = await loadBillingFlags();
  const origin = req.headers.get('origin');
  const ip = getTrustedClientIp(req.headers);
  try {
    const outcome = await checkoutPostCore(
      {
        db: prisma,
        cfg: getPaynkolayConfig(),
        flags,
        vault: flags.cardStorage ? await loadCardVaultDeps() : null,
        envCheck: (env) => loadHostedPaymentEnvCheck(env),
        rateLimit,
        isIpBlocked: (value) => isBlocked(checkoutIpBlockKey(value)),
        recaptchaConfigured: isRecaptchaServerConfigured(),
        siteUrl: SITE_URL,
        addonRows: await getModuleAddonRows(),
        now: () => new Date(),
        capture: (message, fingerprint, extra) =>
          Sentry.captureMessage(message, { level: 'error', fingerprint: [fingerprint], tags: { billing: 'checkout' }, extra }),
      },
      {
        actor: await getPanelActorFromRequest(req),
        originOk: billingFormOriginOk(origin, req.headers.get('sec-fetch-site'), allowedBillingOrigins(req.nextUrl.origin)),
        ip,
        userAgent: req.headers.get('user-agent'),
      },
      parsed,
    );
    if (outcome.kind === 'redirect') return seeOther(outcome.location);
    return htmlResponse(outcome.html);
  } catch (err) {
    Sentry.captureException(safeError(err, 'checkout'), { tags: { billing: 'checkout' } });
    return seeOther(`/billing/${parsed.locale}/checkout?error=unavailable`);
  }
}

// Server-Timing: auth, db, ratelimit, google, total (CLAUDE.md §56).
export const GET = withServerTiming(handleGET);
