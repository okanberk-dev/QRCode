import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PrismaClient } from '@prisma/client';
import { loadCheckoutReview } from '../src/lib/billing/checkout-review';
import { fakePrisma } from './fixtures/fake-prisma';
import { fixedClock } from './fixtures/paynkolay-fakes';

// The review page projects the paid period like settlement does: an owner
// paying during the trial keeps the remaining trial days (the period starts
// at the trial end); a paying owner's new plan starts now.

describe('checkout review: projected period during the trial', () => {
  async function setup(user: { plan: string; trialEndsAt: Date | null }) {
    const clock = fixedClock('2027-03-10T09:00:00Z');
    const db = fakePrisma(clock);
    await db.user.create({
      data: { id: 'u1', email: 'u1@example.test', emailVerified: true, createdAt: new Date('2027-02-24T09:00:00Z'), lastLoginRiskScore: 0.9, lastLoginRiskAt: clock(), ...user },
    });
    await db.subscriptionPlan.create({
      data: {
        id: 'plan_growth', nameTr: 'Büyüme', nameEn: 'Growth', descriptionTr: '-', descriptionEn: '-',
        priceTry: 999, priceUsd: 20, priceYearlyTry: 9990, period: 'month', featuresTr: [], featuresEn: [],
        buttonTextTr: '', buttonTextEn: '', buttonHref: '', isActive: true, isFeatured: true, sortOrder: 20,
        discountActive: false, discountType: null, discountValue: null, discountLabelTr: null, discountLabelEn: null,
        paymentProvider: 'paynkolay', maxBusinesses: 3, updatedAt: clock(),
      },
    });
    return {
      db: db.client as unknown as PrismaClient,
      flags: { cardStorage: false, hostedCardSelect: false },
      configured: true,
      userId: 'u1',
      locale: 'tr' as const,
      intent: 'new' as const,
      planId: 'plan_growth',
      cycle: 'monthly' as const,
      error: null,
      recaptchaConfigured: false,
      now: clock(),
    };
  }

  it('starts at the trial end while trial days are left', async () => {
    const model = await loadCheckoutReview(await setup({ plan: 'trial', trialEndsAt: new Date('2027-03-15T09:00:00Z') }));
    assert.equal(model.blocked, null);
    assert.deepEqual(model.period, { from: '2027-03-15T09:00:00.000Z', to: '2027-04-15T09:00:00.000Z' });
  });

  it('starts now once the trial is over; an owner who paid during the trial still starts at the trial end', async () => {
    const over = await loadCheckoutReview(await setup({ plan: 'trial', trialEndsAt: new Date('2027-03-01T09:00:00Z') }));
    assert.equal(over.period?.from, '2027-03-10T09:00:00.000Z');
    const paying = await loadCheckoutReview(await setup({ plan: 'monthly', trialEndsAt: new Date('2027-03-15T09:00:00Z') }));
    assert.equal(paying.period?.from, '2027-03-15T09:00:00.000Z');
  });
});
