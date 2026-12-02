/**
 * Paying during the trial keeps every module on until the trial ends; the
 * package and its paid add-ons apply then, once (CLAUDE.md §5.2, §15.2).
 * Runs against a real PostgreSQL. Skipped unless TEST_DATABASE_URL points at a
 * scratch database migrated with `prisma migrate deploy`.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { randomTestKey } from './fixtures/paynkolay-fakes';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;
const DAY = 24 * 3600_000;

const ALL_ON = {
  pulseAiEnabled: true,
  aiAnalyticsEnabled: true,
  menuEnabled: true,
  surveysEnabled: true,
  loyaltyEnabled: true,
  externalPlatformsEnabled: true,
};

describe('modules after a trial paid for', { skip }, () => {
  let db: PrismaClient;
  let mods: typeof import('../src/lib/plan-modules');
  let billing: typeof import('../src/lib/billing/paynkolay-billing');
  let vault: typeof import('../src/lib/billing/vault-crypto');
  const suffix = Math.random().toString(36).slice(2, 10);
  const users: string[] = [];
  let planId = '';

  async function owner(tag: string, plan: string, trialEndsAt: Date | null): Promise<string> {
    const id = (
      await db.user.create({
        data: { email: `paidtrial-${tag}-${suffix}@example.invalid`, passwordHash: 'x', plan, trialEndsAt },
        select: { id: true },
      })
    ).id;
    users.push(id);
    await db.restaurant.create({ data: { name: `R ${tag}`, slug: `paidtrial-${tag}-${suffix}`, userId: id, ...ALL_ON } });
    return id;
  }

  async function switches(userId: string) {
    return db.restaurant.findFirst({
      where: { userId },
      select: { pulseAiEnabled: true, loyaltyEnabled: true, surveysEnabled: true, menuEnabled: true, externalPlatformsEnabled: true },
    });
  }

  before(async () => {
    // The lib functions use the app's Prisma client: point it at the scratch database first.
    process.env.DATABASE_URL = url;
    mods = await import('../src/lib/plan-modules');
    billing = await import('../src/lib/billing/paynkolay-billing');
    vault = await import('../src/lib/billing/vault-crypto');
    db = new PrismaClient({ datasources: { db: { url } } });
    planId = (
      await db.subscriptionPlan.create({
        data: {
          nameTr: `paidtrial-${suffix}`,
          nameEn: `paidtrial-${suffix}`,
          descriptionTr: '-',
          descriptionEn: '-',
          priceTry: 499,
          featuresTr: [],
          featuresEn: [],
          paymentProvider: 'paynkolay',
          moduleKeys: ['externalPlatforms', 'menu'],
          modulesManaged: true,
        },
        select: { id: true },
      })
    ).id;
  });

  after(async () => {
    if (!db) return;
    await db.restaurant.deleteMany({ where: { userId: { in: users } } });
    await db.billingPayment.deleteMany({ where: { userId: { in: users } } });
    await db.billingInvoice.deleteMany({ where: { userId: { in: users } } });
    await db.billingSubscription.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.subscriptionPlan.deleteMany({ where: { id: planId } });
    await db.$disconnect();
    const { prisma } = await import('../src/lib/prisma');
    await prisma.$disconnect();
  });

  it('settle during the trial keeps the modules; the trial end applies plan + add-on once', async () => {
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 5 * DAY);
    const u = await owner('settle', 'trial', trialEnd);
    const pay = await db.billingPayment.create({
      data: { userId: u, subscriptionPlanId: planId, billingCycle: 'monthly', amountMinor: 79800, providerEnv: 'live', addonModules: ['loyalty'] },
      select: { id: true },
    });
    // Real applyPlanModulesForOwner (the default dependency).
    const result = await billing.settlePaynkolayPayment(
      pay.id,
      { kind: 'succeeded', referenceCode: `PT-${suffix}`, amountMinor: 79800 },
      { hmac: vault.loadHmacKeys({ BILLING_HMAC_KEY: randomTestKey() }), backfillDone: true, binding: null, capture: () => {} },
    );
    assert.equal(result, 'succeeded');
    const user = await db.user.findUnique({ where: { id: u }, select: { plan: true, trialEndsAt: true } });
    assert.equal(user?.plan, 'monthly');
    assert.equal(user?.trialEndsAt?.toISOString(), trialEnd.toISOString(), 'the trial end is kept');
    assert.deepEqual(await switches(u), {
      pulseAiEnabled: true,
      loyaltyEnabled: true,
      surveysEnabled: true,
      menuEnabled: true,
      externalPlatformsEnabled: true,
    });
    // Other callers (admin billing, new business) do nothing while the trial runs.
    assert.equal(await mods.applyPlanModulesForOwner(u), 0);
    // Not due yet.
    assert.equal(await mods.applyModulesAfterPaidTrial(u, now), null);

    const later = new Date(trialEnd.getTime() + 60_000);
    assert.equal(await mods.applyModulesAfterPaidTrial(u, later), 1);
    assert.deepEqual(await switches(u), {
      pulseAiEnabled: false,
      loyaltyEnabled: true,
      surveysEnabled: false,
      menuEnabled: true,
      externalPlatformsEnabled: true,
    });
    assert.equal((await db.user.findUnique({ where: { id: u }, select: { trialEndsAt: true } }))?.trialEndsAt, null);
    // Runs once.
    assert.equal(await mods.applyModulesAfterPaidTrial(u, later), null);
  });

  it('an add-on bought after paying during the trial keeps the trial and its modules', async () => {
    const now = new Date();
    const trialEnd = new Date(now.getTime() + 6 * DAY);
    const u = await owner('addon', 'trial', trialEnd);
    const deps = { hmac: vault.loadHmacKeys({ BILLING_HMAC_KEY: randomTestKey() }), backfillDone: true, binding: null, capture: () => {} };
    const pay = (amountMinor: number, addonModules: string[]) =>
      db.billingPayment.create({
        data: { userId: u, subscriptionPlanId: planId, billingCycle: 'monthly', amountMinor, providerEnv: 'live', addonModules },
        select: { id: true },
      });
    const first = await pay(49900, []);
    assert.equal(await billing.settlePaynkolayPayment(first.id, { kind: 'succeeded', referenceCode: `PA0-${suffix}`, amountMinor: 49900 }, deps), 'succeeded');
    const second = await pay(79800, ['loyalty']);
    assert.equal(
      await billing.settlePaynkolayPayment(second.id, { kind: 'succeeded', referenceCode: `PA1-${suffix}`, amountMinor: 79800 }, deps),
      'succeeded',
    );
    const user = await db.user.findUnique({ where: { id: u }, select: { plan: true, trialEndsAt: true } });
    assert.equal(user?.plan, 'monthly');
    assert.equal(user?.trialEndsAt?.toISOString(), trialEnd.toISOString(), 'the trial end is kept');
    const sub = await db.billingSubscription.findUnique({ where: { userId: u }, select: { renewsAt: true, addonModules: true } });
    assert.deepEqual(sub?.addonModules, ['loyalty']);
    assert.ok(sub?.renewsAt && sub.renewsAt.getTime() > trialEnd.getTime(), 'the paid period starts after the trial end');
    assert.deepEqual(await switches(u), {
      pulseAiEnabled: true,
      loyaltyEnabled: true,
      surveysEnabled: true,
      menuEnabled: true,
      externalPlatformsEnabled: true,
    });
  });

  it('a paid owner whose trial ended with nothing to apply still has the trial end cleared', async () => {
    const now = new Date();
    const u = await owner('nosub', 'monthly', new Date(now.getTime() - DAY));
    assert.equal(await mods.applyModulesAfterPaidTrial(u, now), 0);
    assert.equal(await mods.applyModulesAfterPaidTrial(u, now), null, 'nothing due afterwards');
    assert.equal((await db.user.findUnique({ where: { id: u }, select: { trialEndsAt: true } }))?.trialEndsAt, null);
    assert.equal((await switches(u))?.pulseAiEnabled, true, 'switches untouched');
  });

  it('sweep: only paid owners whose trial ended, on a plan that manages modules', async () => {
    const now = new Date();
    const subFor = (userId: string, source = 'paynkolay') =>
      db.billingSubscription.create({
        data: {
          userId,
          plan: 'monthly',
          status: 'active',
          source,
          subscriptionPlanId: planId,
          billingCycle: 'monthly',
          renewsAt: new Date(now.getTime() + 20 * DAY),
          addonModules: ['surveys'],
        },
      });
    const due = await owner('due', 'monthly', new Date(now.getTime() - DAY));
    await subFor(due);
    const manual = await owner('manual', 'monthly', new Date(now.getTime() - DAY));
    await subFor(manual, 'manual');
    const running = await owner('running', 'monthly', new Date(now.getTime() + DAY));
    await subFor(running);
    const trialOnly = await owner('trialonly', 'trial', new Date(now.getTime() - DAY));

    const r = await mods.applyModulesAfterPaidTrials(now);
    assert.equal(r.failed, 0);
    assert.ok(r.applied >= 2);
    assert.equal((await switches(due))?.surveysEnabled, true, 'card add-on kept');
    assert.equal((await switches(due))?.pulseAiEnabled, false);
    assert.equal((await switches(manual))?.surveysEnabled, false, 'add-ons are card only');
    assert.equal((await switches(running))?.pulseAiEnabled, true, 'trial still running');
    assert.equal((await switches(trialOnly))?.pulseAiEnabled, true, 'unpaid trials are the free plan sweep');
    const left = await db.user.findMany({ where: { id: { in: [due, manual, running, trialOnly] } }, select: { id: true, trialEndsAt: true } });
    const ends = Object.fromEntries(left.map((x) => [x.id, x.trialEndsAt]));
    assert.equal(ends[due], null);
    assert.equal(ends[manual], null);
    assert.notEqual(ends[running], null);
    assert.notEqual(ends[trialOnly], null);
  });
});
