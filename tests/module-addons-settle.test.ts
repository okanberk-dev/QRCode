/**
 * Add-on modules through settlement and plan modules against a real
 * PostgreSQL (CLAUDE.md §5.2, §44.3). Skipped unless TEST_DATABASE_URL points
 * at a scratch database migrated with `prisma migrate deploy`.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { settlePaynkolayPayment, type SettleDeps } from '../src/lib/billing/paynkolay-billing';
import { loadHmacKeys } from '../src/lib/billing/vault-crypto';
import { randomTestKey } from './fixtures/paynkolay-fakes';

const url = process.env.TEST_DATABASE_URL?.trim();
const liveRef = process.env.BILLING_LIVE_DB_REF?.trim();
const skip = !url ? 'TEST_DATABASE_URL not set' : liveRef && url.includes(liveRef) ? 'refusing the production database' : false;
const DAY = 24 * 3600_000;

describe('add-on modules: settlement', { skip }, () => {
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
    capture: () => {},
    applyPlanModules: async () => 0,
  });
  const ok = (ref: string, amountMinor: number) => ({ kind: 'succeeded' as const, referenceCode: ref, amountMinor });

  before(async () => {
    db = new PrismaClient({ datasources: { db: { url } } });
    planId = (
      await db.subscriptionPlan.create({
        data: {
          nameTr: `addon-${suffix}`,
          nameEn: `addon-${suffix}`,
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
    await db.billingPayment.deleteMany({ where: { userId: { in: users } } });
    await db.billingInvoice.deleteMany({ where: { userId: { in: users } } });
    await db.billingSubscription.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.subscriptionPlan.deleteMany({ where: { id: planId } });
    await db.$disconnect();
  });

  it('adding a module is a plan change (unused days carry over); the same set stacks', async () => {
    const u = (
      await db.user.create({
        data: { email: `addon-${suffix}@example.invalid`, passwordHash: 'x', plan: 'monthly' },
        select: { id: true },
      })
    ).id;
    users.push(u);
    const now = new Date('2027-01-10T09:00:00Z');
    const renewsAt = new Date(now.getTime() + 15 * DAY);
    await db.billingSubscription.create({
      data: {
        userId: u,
        plan: 'monthly',
        status: 'active',
        source: 'paynkolay',
        subscriptionPlanId: planId,
        billingCycle: 'monthly',
        renewsAt,
        amount: 499,
        currency: 'TRY',
      },
    });
    const pay = (amountMinor: number, addonModules: string[]) =>
      db.billingPayment.create({
        data: { userId: u, subscriptionPlanId: planId, billingCycle: 'monthly', amountMinor, providerEnv: 'live', addonModules },
        select: { id: true },
      });

    // 499 + 299 (loyalty) TL: a new period from now plus the value of 15 unused days of 499 TL.
    const p1 = await pay(79800, ['loyalty']);
    assert.equal(await settlePaynkolayPayment(p1.id, ok(`A1-${suffix}`, 79800), deps(now)), 'succeeded');
    const s1 = await db.billingSubscription.findUnique({ where: { userId: u }, select: { renewsAt: true, addonModules: true } });
    assert.deepEqual(s1?.addonModules, ['loyalty']);
    // Stacked would be 25 Feb (old end + 1 month); a plan change is 19 Jan (9 carried days) + 1 month = 19 Feb.
    assert.equal(s1?.renewsAt?.toISOString(), '2027-02-19T09:00:00.000Z');
    const inv = await db.billingInvoice.findFirst({ where: { userId: u }, select: { description: true } });
    assert.match(inv?.description ?? '', new RegExp(`^addon-${suffix} paketi · Aylık abonelik · Ek modül: Sadakat kartı`));

    // The same plan with the same add-ons stacks on the paid period.
    const p2 = await pay(79800, ['loyalty']);
    assert.equal(await settlePaynkolayPayment(p2.id, ok(`A2-${suffix}`, 79800), deps(now)), 'succeeded');
    const s2 = await db.billingSubscription.findUnique({ where: { userId: u }, select: { renewsAt: true, addonModules: true } });
    assert.equal(s2?.renewsAt?.toISOString(), '2027-03-19T09:00:00.000Z', 'stacked on the paid period');
    assert.deepEqual(s2?.addonModules, ['loyalty']);

    // Dropping the add-on: plan change again, the subscription no longer holds it.
    const p3 = await pay(49900, []);
    assert.equal(await settlePaynkolayPayment(p3.id, ok(`A3-${suffix}`, 49900), deps(now)), 'succeeded');
    assert.deepEqual((await db.billingSubscription.findUnique({ where: { userId: u }, select: { addonModules: true } }))?.addonModules, []);
  });

  it('a Genel subscriber who moves to Premium: unused days carry over, the old add-ons are left behind', async () => {
    const plan = (name: string, priceTry: number, moduleKeys: string[]) =>
      db.subscriptionPlan.create({
        data: {
          nameTr: name,
          nameEn: name,
          descriptionTr: '-',
          descriptionEn: '-',
          priceTry,
          featuresTr: [],
          featuresEn: [],
          paymentProvider: 'paynkolay',
          moduleKeys,
          modulesManaged: true,
        },
        select: { id: true },
      });
    const genel = await plan(`genel-${suffix}`, 0, []);
    const premium = await plan(`premium-${suffix}`, 900, ['externalPlatforms', 'menu', 'surveys', 'loyalty', 'pulseAi', 'aiAnalytics']);
    const u = (
      await db.user.create({ data: { email: `move-${suffix}@example.invalid`, passwordHash: 'x', plan: 'monthly' }, select: { id: true } })
    ).id;
    users.push(u);
    const now = new Date('2027-01-10T09:00:00Z');
    await db.billingSubscription.create({
      data: {
        userId: u,
        plan: 'monthly',
        status: 'active',
        source: 'paynkolay',
        subscriptionPlanId: genel.id,
        billingCycle: 'monthly',
        renewsAt: new Date(now.getTime() + 15 * DAY),
        amount: 548,
        currency: 'TRY',
        addonModules: ['pulseAi', 'loyalty'],
      },
    });
    const pay = await db.billingPayment.create({
      data: { userId: u, subscriptionPlanId: premium.id, billingCycle: 'monthly', amountMinor: 90000, providerEnv: 'live' },
      select: { id: true },
    });
    assert.equal(await settlePaynkolayPayment(pay.id, ok(`M1-${suffix}`, 90000), deps(now)), 'succeeded');
    const sub = await db.billingSubscription.findUnique({
      where: { userId: u },
      select: { subscriptionPlanId: true, renewsAt: true, addonModules: true },
    });
    assert.equal(sub?.subscriptionPlanId, premium.id);
    assert.deepEqual(sub?.addonModules, []);
    // 15 days of 548 TL are 9 days of 900 TL: 19 Jan + 1 month.
    assert.equal(sub?.renewsAt?.toISOString(), '2027-02-19T09:00:00.000Z');
    const inv = await db.billingInvoice.findFirst({ where: { userId: u }, select: { description: true } });
    assert.match(inv?.description ?? '', new RegExp(`^premium-${suffix} paketi · Aylık abonelik`));
    await db.subscriptionPlan.deleteMany({ where: { id: { in: [genel.id, premium.id] } } });
  });

  it('a past-due renewal that leaves out an add-on the plan now includes keeps the grace anchor', async () => {
    // The plan now includes loyalty, so a renewal charges no add-on (renewalAddons / checkout clamp).
    const included = (
      await db.subscriptionPlan.create({
        data: {
          nameTr: `addon-inc-${suffix}`,
          nameEn: `addon-inc-${suffix}`,
          descriptionTr: '-',
          descriptionEn: '-',
          priceTry: 499,
          featuresTr: [],
          featuresEn: [],
          paymentProvider: 'paynkolay',
          moduleKeys: ['externalPlatforms', 'menu', 'loyalty'],
          modulesManaged: true,
        },
        select: { id: true },
      })
    ).id;
    const u = (
      await db.user.create({
        data: { email: `addon-grace-${suffix}@example.invalid`, passwordHash: 'x', plan: 'monthly' },
        select: { id: true },
      })
    ).id;
    users.push(u);
    try {
      const now = new Date('2027-01-10T09:00:00Z');
      const periodEnd = new Date(now.getTime() - 2 * DAY); // 8 Jan, in grace
      await db.billingSubscription.create({
        data: {
          userId: u,
          plan: 'monthly',
          status: 'past_due',
          source: 'paynkolay',
          subscriptionPlanId: included,
          billingCycle: 'monthly',
          renewsAt: periodEnd,
          amount: 798,
          currency: 'TRY',
          addonModules: ['loyalty'],
        },
      });
      const pay = await db.billingPayment.create({
        data: { userId: u, subscriptionPlanId: included, billingCycle: 'monthly', amountMinor: 49900, providerEnv: 'live', addonModules: [] },
        select: { id: true },
      });
      assert.equal(await settlePaynkolayPayment(pay.id, ok(`G1-${suffix}`, 49900), deps(now)), 'succeeded');
      const s = await db.billingSubscription.findUnique({ where: { userId: u }, select: { renewsAt: true, addonModules: true } });
      // Anchored to the old period end (8 Jan + 1 month), not restarted from now (10 Feb).
      assert.equal(s?.renewsAt?.toISOString(), '2027-02-08T09:00:00.000Z');
      assert.deepEqual(s?.addonModules, []);
    } finally {
      await db.billingPayment.deleteMany({ where: { userId: u } });
      await db.billingInvoice.deleteMany({ where: { userId: u } });
      await db.billingSubscription.deleteMany({ where: { userId: u } });
      await db.subscriptionPlan.deleteMany({ where: { id: included } });
    }
  });
});
