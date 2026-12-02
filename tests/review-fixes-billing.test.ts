/**
 * Review fixes for the plan / extra-business billing work (CLAUDE.md §15.2):
 * - legacy plan = 'free' owners go through the normal lapse flow (migration);
 * - the "add a business" offer only when the card checkout can sell it;
 * - up to 4 digits for `extra` on the saved-card checkout paths;
 * - a stale trial end is cleared once a plan change restarts the period;
 * - the admin seed never lowers the extra-business cap below what subscribers use.
 *
 * Pure tests always run; the settlement case needs TEST_DATABASE_URL (a
 * scratch database migrated with `prisma migrate deploy`).
 */

import { after, before, describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaClient } from '@prisma/client';
import {
  extraBusinessCheckoutHref,
  keepExtraBusinessesInUse,
  ownerBusinessLimitFrom,
  type OwnerBusinessLimitRows,
} from '../src/lib/plan-limits';
import { parseCheckoutForm, parseExtraBusinessesParam } from '../src/lib/billing/checkout-post';
import {
  planChangeCreditDays,
  planChangeTrialEndReset,
  settlePaynkolayPayment,
  trialCarryOverStart,
  type PlanChangeCreditInput,
  type SettleDeps,
} from '../src/lib/billing/paynkolay-billing';
import { loadHmacKeys } from '../src/lib/billing/vault-crypto';
import { clampExtraBusinesses } from '../src/lib/subscription-plans';
import { randomTestKey } from './fixtures/paynkolay-fakes';

const ROOT = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const DAY = 24 * 3600_000;

// ── Finding 1: legacy 'free' owners ────────────────────────────────────────

test('migration: legacy free owners without an active subscription become expired', () => {
  const sql = read('prisma/migrations/20261208090000_legacy_free_plan/migration.sql');
  const stmt = sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n');
  assert.match(stmt, /UPDATE "users" u\s+SET "plan" = 'expired'/);
  assert.match(stmt, /u\."role" = 'restaurant_owner'/);
  assert.match(stmt, /u\."plan" = 'free'/);
  assert.match(stmt, /NOT EXISTS \(\s*SELECT 1 FROM "billing_subscriptions" s\s+WHERE s\."user_id" = u\."id" AND s\."status" IN \('active', 'past_due'\)\s*\)/);
  // Only the plan changes: no trial end, module or business is touched here (the lapse flow does that).
  assert.equal((stmt.match(/UPDATE /g) ?? []).length, 1);
  assert.doesNotMatch(stmt, /DELETE|trial_ends_at|restaurants/);
});

// ── Findings 7 + 8: the extra-business offer ───────────────────────────────

function rows(
  sub: Partial<NonNullable<OwnerBusinessLimitRows['sub']>> | null,
  plan: Partial<NonNullable<NonNullable<OwnerBusinessLimitRows['sub']>['subscriptionPlan']>> = {},
  userPlan: string | null = 'monthly',
): OwnerBusinessLimitRows {
  if (sub === null) return { sub: null, userPlan };
  return {
    sub: {
      status: 'active',
      source: 'paynkolay',
      billingCycle: 'monthly',
      extraBusinesses: 0,
      subscriptionPlan: {
        id: 'growth',
        maxBusinesses: 3,
        nameTr: 'Büyüme',
        nameEn: 'Growth',
        paymentProvider: 'paynkolay',
        priceTry: 999,
        maxExtraBusinesses: 6,
        extraBusinessPriceTry: 249,
        extraBusinessPriceUsd: 5,
        ...plan,
      },
      ...sub,
    },
    userPlan,
  };
}

describe('getOwnerBusinessLimit: extra-business offer', () => {
  it('card subscription with a TL extra price: offer with the next count and a checkout link', () => {
    const limit = ownerBusinessLimitFrom(rows({ extraBusinesses: 2, billingCycle: 'yearly' }));
    assert.ok(limit);
    assert.equal(limit.maxBusinesses, 5);
    assert.deepEqual(limit.extra, { planId: 'growth', cycle: 'yearly', next: 3, tryMonthly: 249, usdMonthly: 5, modules: [] });
    assert.equal(
      extraBusinessCheckoutHref(limit, 'tr'),
      '/api/billing/paynkolay/checkout?planId=growth&cycle=yearly&locale=tr&extra=3',
    );
  });

  it('the add-business link keeps the owner\'s add-on modules', () => {
    const limit = ownerBusinessLimitFrom(rows({ extraBusinesses: 1, addonModules: ['loyalty', 'pulseAi'] }));
    assert.ok(limit?.extra);
    assert.deepEqual(limit.extra.modules, ['pulseAi', 'loyalty']);
    assert.match(extraBusinessCheckoutHref(limit, 'en') ?? '', /&extra=2&modules=pulseAi,loyalty$/);
  });

  it('manual (admin-billed) subscription: the cap applies, no card offer (finding 7)', () => {
    const limit = ownerBusinessLimitFrom(rows({ source: 'manual', extraBusinesses: 1 }));
    assert.ok(limit);
    assert.equal(limit.maxBusinesses, 4);
    assert.equal(limit.extra, null);
    assert.equal(extraBusinessCheckoutHref(limit, 'tr'), null);
  });

  it('USD-only extra price: no offer, the card checkout could not price it (finding 8)', () => {
    const limit = ownerBusinessLimitFrom(rows({}, { extraBusinessPriceTry: null, extraBusinessPriceUsd: 5 }));
    assert.equal(limit?.extra, null);
    assert.equal(ownerBusinessLimitFrom(rows({}, { extraBusinessPriceTry: 0 }))?.extra, null);
  });

  it('plan not sold by card, or without a TL plan price: no offer', () => {
    assert.equal(ownerBusinessLimitFrom(rows({}, { paymentProvider: 'manual' }))?.extra, null);
    assert.equal(ownerBusinessLimitFrom(rows({}, { priceTry: 0 }))?.extra, null);
  });

  it('every extra slot already paid for: no offer', () => {
    assert.equal(ownerBusinessLimitFrom(rows({ extraBusinesses: 6 }))?.extra, null);
  });

  it('free plan: one business, no offer; trial or no subscription: no cap', () => {
    const free = ownerBusinessLimitFrom(rows(null, {}, 'free'));
    assert.equal(free?.isFree, true);
    assert.equal(free?.maxBusinesses, 1);
    assert.equal(free?.extra, null);
    assert.equal(ownerBusinessLimitFrom(rows(null, {}, 'trial')), null);
    assert.equal(ownerBusinessLimitFrom(rows({ status: 'canceled' }, {}, 'expired')), null);
  });
});

// ── Finding 11: `extra` up to 4 digits on the saved-card paths ─────────────

describe('saved-card checkout: extra businesses parameter', () => {
  it('parseExtraBusinessesParam accepts 0–9999, anything else is 0', () => {
    assert.equal(parseExtraBusinessesParam('3'), 3);
    assert.equal(parseExtraBusinessesParam(' 110 '), 110);
    assert.equal(parseExtraBusinessesParam('1000'), 1000);
    assert.equal(parseExtraBusinessesParam('12345'), 0);
    assert.equal(parseExtraBusinessesParam('-2'), 0);
    assert.equal(parseExtraBusinessesParam('1e3'), 0);
    assert.equal(parseExtraBusinessesParam(''), 0);
    assert.equal(parseExtraBusinessesParam(null), 0);
  });

  it('the review form keeps a three-digit extra; clampExtraBusinesses still caps it to the plan', () => {
    const fields: Record<string, string> = { planId: 'chain', cycle: 'monthly', extra: '110' };
    const form = parseCheckoutForm((name) => fields[name] ?? null);
    assert.equal(form.extraBusinesses, 110);
    const plan = { maxBusinesses: 10, maxExtraBusinesses: 200, extraBusinessPriceTry: 199, extraBusinessPriceUsd: 4 };
    assert.equal(clampExtraBusinesses(plan, form.extraBusinesses), 110);
    assert.equal(clampExtraBusinesses({ ...plan, maxExtraBusinesses: 20 }, form.extraBusinesses), 20);
  });

  it('the GET redirect, the review page and the form parser share the parser (no two-digit pattern left)', () => {
    for (const rel of [
      'src/app/api/billing/paynkolay/checkout/route.ts',
      'src/app/billing/[locale]/checkout/page.tsx',
      'src/lib/billing/checkout-post.ts',
    ]) {
      const src = read(rel);
      assert.doesNotMatch(src, /\\d\{1,2\}/, rel);
      assert.match(src, /parseExtraBusinessesParam\(/, rel);
    }
  });
});

// ── Finding 18: a stale trial end after a plan change ──────────────────────

describe('plan change after paying during the trial', () => {
  const t0 = new Date('2027-05-01T09:00:00Z');
  const trialEnd = new Date(t0.getTime() + 10 * DAY);

  it('planChangeTrialEndReset: only when the new period does not start at a future trial end', () => {
    // Still on the trial: the period starts at the trial end, nothing to clear.
    const trialing = { plan: 'trial', trialEndsAt: trialEnd };
    assert.equal(planChangeTrialEndReset(trialing, trialCarryOverStart(trialing, t0), t0), false);
    // Already paying, trial end ahead: the period restarts now, so the trial end goes.
    const paying = { plan: 'monthly', trialEndsAt: trialEnd };
    assert.equal(planChangeTrialEndReset(paying, trialCarryOverStart(paying, t0), t0), true);
    // Trial end in the past or missing: nothing to clear.
    assert.equal(planChangeTrialEndReset({ trialEndsAt: new Date(t0.getTime() - DAY) }, null, t0), false);
    assert.equal(planChangeTrialEndReset({ trialEndsAt: null }, null, t0), false);
    assert.equal(planChangeTrialEndReset(null, null, t0), false);
  });

  it('the second change counts every paid day once the trial end is cleared; the first still uses the floor', () => {
    const base = (now: Date, renewsAt: Date, amount: number): PlanChangeCreditInput => ({
      current: { source: 'paynkolay', status: 'active', renewsAt, amount, currency: 'TRY', billingCycle: 'monthly' },
      newAmount: 1497,
      newCycle: 'monthly',
      now,
    });
    // First change (day 1): the running period started at the trial end, the floor keeps days 1–10 out.
    const day1 = new Date(t0.getTime() + DAY);
    const firstPeriodEnd = new Date(trialEnd.getTime() + (365 / 12) * DAY);
    const first = base(day1, firstPeriodEnd, 999);
    assert.ok(planChangeCreditDays({ ...first, trialEndsAt: trialEnd }) < planChangeCreditDays(first));
    // Second change (day 2) on a period that restarted on day 1: every day from now is paid for.
    const day2 = new Date(t0.getTime() + 2 * DAY);
    const secondPeriodEnd = new Date(day1.getTime() + 55 * DAY);
    const second = base(day2, secondPeriodEnd, 1248);
    const withStale = planChangeCreditDays({ ...second, trialEndsAt: trialEnd });
    const cleared = planChangeCreditDays({ ...second, trialEndsAt: null });
    assert.ok(cleared > withStale, `cleared ${cleared} > stale ${withStale}`);
  });
});

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;

describe('settlement clears a stale trial end (PostgreSQL)', { skip }, () => {
  let db: PrismaClient;
  const suffix = Math.random().toString(36).slice(2, 10);
  const hmac = loadHmacKeys({ BILLING_HMAC_KEY: randomTestKey() });
  const users: string[] = [];
  let planId = '';

  const deps = (now: Date): Partial<SettleDeps> => ({
    db,
    hmac,
    backfillDone: true,
    binding: null,
    now: () => now,
    capture: () => undefined,
    applyPlanModules: async () => 0,
  });
  const ok = (ref: string, amountMinor: number) => ({ kind: 'succeeded' as const, referenceCode: ref, amountMinor });

  before(async () => {
    db = new PrismaClient({ datasources: { db: { url } } });
    const plan = await db.subscriptionPlan.create({
      data: {
        nameTr: `trial-reset-${suffix}`,
        nameEn: `trial-reset-${suffix}`,
        descriptionTr: '-',
        descriptionEn: '-',
        priceTry: 999,
        featuresTr: [],
        featuresEn: [],
        paymentProvider: 'paynkolay',
        maxBusinesses: 3,
        maxExtraBusinesses: 6,
        extraBusinessPriceTry: 249,
      },
      select: { id: true },
    });
    planId = plan.id;
  });

  after(async () => {
    if (!db) return;
    await db.billingPayment.deleteMany({ where: { userId: { in: users } } });
    await db.billingInvoice.deleteMany({ where: { userId: { in: users } } });
    await db.billingSubscription.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.subscriptionPlan.deleteMany({ where: { id: planId } });
    await db.$disconnect();
  });

  it('paying during the trial keeps the trial end; a later plan change clears it', async () => {
    const t0 = new Date('2027-05-01T09:00:00Z');
    const trialEnd = new Date(t0.getTime() + 10 * DAY);
    const u = await db.user.create({
      data: { email: `trial-reset-${suffix}@example.invalid`, passwordHash: 'x', plan: 'trial', trialEndsAt: trialEnd },
      select: { id: true },
    });
    users.push(u.id);
    const pay = (extra: number, amountMinor: number) =>
      db.billingPayment.create({
        data: { userId: u.id, subscriptionPlanId: planId, billingCycle: 'monthly', amountMinor, providerEnv: 'live', extraBusinesses: extra },
        select: { id: true },
      });
    const trialEndOf = async () => (await db.user.findUnique({ where: { id: u.id }, select: { trialEndsAt: true } }))?.trialEndsAt;

    // Day 0, on the trial: the period starts at the trial end, which stays.
    assert.equal(await settlePaynkolayPayment((await pay(0, 99900)).id, ok(`R0-${suffix}`, 99900), deps(t0)), 'succeeded');
    assert.equal((await trialEndOf())?.toISOString(), trialEnd.toISOString());

    // Day 1, one extra business (a plan change): the period restarts with carried-over days; the trial end is cleared.
    const day1 = new Date(t0.getTime() + DAY);
    assert.equal(await settlePaynkolayPayment((await pay(1, 124800)).id, ok(`R1-${suffix}`, 124800), deps(day1)), 'succeeded');
    assert.equal(await trialEndOf(), null);
  });
});

// ── Finding 19: the admin seed keeps the extras subscribers pay for ────────

describe('keepExtraBusinessesInUse', () => {
  const catalog = { nameEn: 'Starter', maxExtraBusinesses: 2, extraBusinessPriceTry: 249, extraBusinessPriceUsd: 5 };

  it('no subscriber with extras: the catalog values as they are', () => {
    assert.deepEqual(keepExtraBusinessesInUse(catalog, 0), catalog);
  });

  it('subscribers use more than the catalog cap: the cap is raised to what they use', () => {
    assert.deepEqual(keepExtraBusinessesInUse(catalog, 4), { ...catalog, maxExtraBusinesses: 4 });
    assert.deepEqual(keepExtraBusinessesInUse(catalog, 2), catalog);
    assert.deepEqual(keepExtraBusinessesInUse({ ...catalog, maxExtraBusinesses: null }, 3), { ...catalog, maxExtraBusinesses: 3 });
  });

  it('a catalog without a TL price never clears the current price while extras are in use', () => {
    const out = keepExtraBusinessesInUse({ ...catalog, extraBusinessPriceTry: null }, 3);
    assert.equal('extraBusinessPriceTry' in out, false);
    assert.equal(out.maxExtraBusinesses, 3);
  });

  it('the seed route reads the in-use maximum per matched plan and passes it through', () => {
    const src = read('src/app/api/admin/plans/seed/route.ts');
    assert.match(src, /billingSubscription\.aggregate\(/);
    assert.match(src, /status: \{ in: \['active', 'past_due'\] \}/);
    assert.match(src, /keepExtraBusinessesInUse\(catalogOwnedPlanData\(plan\), inUse\._max\.extraBusinesses \?\? 0\)/);
  });
});
