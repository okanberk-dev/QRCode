import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyLifecycleRules, type LifecycleApplyParams, type LifecycleIo } from '../src/lib/lifecycle-email-rules';
import type { AlreadySentParams, RecordSentParams } from '../src/lib/email/lifecycle';
import type { MailPlan } from '../src/lib/email/plan-offer-mail';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { setMailCopyDraft } from '../src/lib/email/copy-loader';
import { renderBillingRenewalUpcoming } from '../src/lib/email/templates/billing-renewal-upcoming';
import { BILLING_RENEWAL_UPCOMING_TR } from '../src/lib/email/templates/billing-defaults';
import {
  FREE_PLAN_OFF_ITEMS,
  freePlanOffItems,
  modulesTurnedOff,
  renderFreePlanStarted,
} from '../src/lib/email/templates/free-plan-started';
import { afterLapseSentence } from '../src/lib/free-tier';
import {
  FREE_PLAN_NOTICE_CATCH_UP_DAYS,
  FREE_PLAN_NOTICE_CATCH_UP_MIN_AGE_MS,
  noticesToRetry,
  runFreePlanNoticeCatchUp,
  runFreePlanStartedNotice,
  type FreePlanNoticeDeps,
  type FreePlanNoticeUser,
} from '../src/lib/free-plan-notice';
import { expireLapsedPeriods, runRenewalTick, type RenewalDeps, type RenewalMailer } from '../src/lib/billing/renewal-engine';
import type { BillingFlags } from '../src/lib/billing/flags';
import type { FreeMoveResult } from '../src/lib/free-tier-server';
import { fakeSettings, fakeTransport, fixedClock, testConfig } from './fixtures/paynkolay-fakes';
import { fakeSettle, makeRenewal, memoryRenewalStore, paymentListHandler } from './fixtures/renewal-fakes';

before(() => {
  // Inline copy only; never touch the database.
  for (const locale of ['tr', 'en'] as const) {
    setMailCopyDraft('free-plan-started', locale, {});
    setMailCopyDraft('billing-renewal-upcoming', locale, {});
  }
});

// ─── Finding 5/13: one upgrade suggestion per owner, not per business ───

function plans(locale: 'tr' | 'en'): MailPlan[] {
  return PLAN_CATALOG.map((p) => ({
    id: p.key,
    name: locale === 'tr' ? p.nameTr : p.nameEn,
    moduleKeys: p.moduleKeys,
    maxBusinesses: p.maxBusinesses,
    sortOrder: p.sortOrder,
    priceMonthly: p.priceUsd,
    tryPrices:
      locale === 'tr'
        ? { monthly: p.priceTry, listMonthly: p.priceTry, yearlyTotal: p.priceYearlyTry, yearlyMonthly: Math.round(p.priceYearlyTry / 12) }
        : null,
    discount: { active: false, type: null, value: null, label: '', discountedMonthly: p.priceUsd },
    features: locale === 'tr' ? p.featuresTr : p.featuresEn,
    isFeatured: p.isFeatured,
    contactSales: p.contactSales,
    extraBusiness:
      p.maxExtraBusinesses != null
        ? { max: p.maxExtraBusinesses, tryMonthly: p.extraBusinessPriceTry, usdMonthly: p.extraBusinessPriceUsd }
        : null,
  }));
}

describe('upgrade suggestion cooldown (finding 5/13)', () => {
  it('an owner with several busy businesses gets one mail per run, logged with the business that triggered it', async () => {
    const now = new Date('2027-03-10T09:00:00Z');
    const starter = PLAN_CATALOG.find((p) => p.key === 'starter')!;
    const log: RecordSentParams[] = [];
    const checked: AlreadySentParams[] = [];
    const upgrades: { restaurantName: string }[] = [];
    const io: Partial<LifecycleIo> = {
      alreadySent: async (p) => {
        checked.push(p);
        return log.some(
          (l) => l.type === p.type && (!p.userId || l.userId === p.userId) && (!p.restaurantId || l.restaurantId === p.restaurantId),
        );
      },
      recordSent: async (p) => {
        log.push(p);
      },
      notifyOps: async () => {},
      sendQrNotDownloaded: async () => true,
      sendFirstFeedbackTips: async () => true,
      sendUpgradeSuggestion: async (p) => {
        upgrades.push({ restaurantName: p.restaurantName });
        return true;
      },
    };
    const user: LifecycleApplyParams['user'] = {
      id: 'owner1',
      email: 'owner@example.test',
      name: 'Ayşe',
      plan: 'monthly',
      locale: 'tr',
      createdAt: new Date('2026-12-01T09:00:00Z'),
      subscription: {
        status: 'active',
        renewsAt: new Date('2027-04-01T09:00:00Z'),
        plan: { id: 'starter', moduleKeys: starter.moduleKeys, modulesManaged: true },
      },
      businessCount: 3,
    };
    const restaurant = (id: string, name: string, feedbackCount: number) => ({
      id,
      name,
      qrGenerationCount: 4,
      qrFirstDownloadAt: new Date('2026-12-02T09:00:00Z'),
      feedbackCount,
    });
    for (const r of [restaurant('rA', 'Kadıköy', 120), restaurant('rB', 'Moda', 80), restaurant('rC', 'Bostancı', 60)]) {
      await applyLifecycleRules({ user, restaurant: r, now, appUrl: 'https://www.buaze.com', loadPlans: async (l) => plans(l), io });
    }
    assert.deepEqual(upgrades, [{ restaurantName: 'Kadıköy' }], 'one mail, naming the first (busiest) business');
    const upgradeChecks = checked.filter((c) => c.type === 'upgrade_suggestion');
    assert.equal(upgradeChecks.length, 3);
    for (const c of upgradeChecks) {
      assert.equal(c.restaurantId, undefined, 'the cooldown is keyed by the owner only');
      assert.equal(c.cooldownDays, 30);
    }
    assert.deepEqual(log.filter((l) => l.type === 'upgrade_suggestion'), [
      { userId: 'owner1', restaurantId: 'rA', type: 'upgrade_suggestion' },
    ]);
  });
});

// ─── Finding 14: reminder footnote + no "panel access stopped" mail on the free plan ───

describe('billing reminder footnote (finding 14)', () => {
  const base = {
    variant: 'reminder_7' as const,
    planName: 'Başlangıç',
    amountMinor: 49900,
    cycle: 'monthly' as const,
    periodEnd: new Date('2026-12-17T09:00:00Z'),
    accessUntil: new Date('2026-12-17T09:00:00Z'),
    renewUrl: 'https://www.buaze.com/billing/tr/checkout?intent=renew',
  };

  it('one business: the free plan sentence replaces "panel access stops"', async () => {
    const { html, text } = await renderBillingRenewalUpcoming({ ...base, businessCount: 1 }, 'tr');
    assert.ok(text.includes(afterLapseSentence(1, 'tr')));
    assert.ok(!text.includes(BILLING_RENEWAL_UPCOMING_TR.footnote));
    assert.ok(!html.includes('panel erişiminiz dönem sonunda durur'));
    assert.ok(text.includes('ücretsiz Genel pakette devam eder'));
  });

  it('several businesses: they all stay open on the free General plan (en)', async () => {
    const { text } = await renderBillingRenewalUpcoming({ ...base, businessCount: 3 }, 'en');
    assert.ok(text.includes(afterLapseSentence(3, 'en')));
    assert.ok(text.includes('all your businesses stay open'));
    assert.ok(!text.includes('panel closes'));
  });

  it('without a business count (preview) the editable footnote stays', async () => {
    const { text } = await renderBillingRenewalUpcoming(base, 'tr');
    assert.ok(text.includes(BILLING_RENEWAL_UPCOMING_TR.footnote));
  });
});

function flags(): BillingFlags {
  return {
    binding: { ok: true, env: 'live', reason: null },
    cardStorageIntent: true,
    cardStorage: true,
    hostedCardSelect: false,
    autoCharge: false,
    dryRun: true,
    non3dLimitMinor: null,
    mitCardholderIp: null,
    mitPath: null,
    unknownValues: [],
  };
}

const E = new Date('2026-12-17T09:00:00Z'); // 12:00 Istanbul

function engine(
  start: string,
  owner: { plan?: string | null; businessCount?: number },
  moveToFree?: RenewalDeps['moveToFree'],
) {
  const clock = fixedClock(start);
  const store = memoryRenewalStore(clock);
  const fake = fakeTransport({ PaymentList: paymentListHandler(new Map()) });
  const sent: { variant: string; businessCount?: number | null }[] = [];
  const mailer: RenewalMailer = {
    async upcoming(_to, v) {
      sent.push({ variant: v.variant, businessCount: v.businessCount });
      return true;
    },
    async periodEnded() {
      sent.push({ variant: 'period_ended' });
      return true;
    },
  };
  store.subscriptions.set('u1', { status: 'active', renewsAt: E, autoRenew: false });
  store.owners.set('u1', { email: 'u1@example.test', locale: 'tr' });
  const load = store.loadRenewalContext.bind(store);
  store.loadRenewalContext = async (id) => {
    const ctx = await load(id);
    return ctx && { ...ctx, user: { ...ctx.user, plan: owner.plan ?? 'expired', businessCount: owner.businessCount } };
  };
  const deps: RenewalDeps = {
    store,
    cfg: testConfig({ env: 'live' }),
    transport: fake.transport,
    flags: flags(),
    settings: fakeSettings({ providerEnv: 'live' }),
    clock,
    settle: fakeSettle(store),
    postSettle: async () => {},
    expireLapsed: async () => 0,
    retention: null,
    vault: null,
    captureMessage: () => {},
    captureException: () => {},
    runId: 'run1',
    mailer,
    siteUrl: 'https://www.buaze.com',
    moveToFree,
  };
  return { clock, store, deps, sent };
}

function queuedPeriodEnded(store: ReturnType<typeof memoryRenewalStore>) {
  store.renewals.push(
    makeRenewal({ id: 'r1', userId: 'u1', periodEnd: E, state: 'lapsed', noticeClaimedAt: E, lastCallClaimedAt: E, pendingMail: 'period_ended' }),
  );
}

describe('renewal engine and the free plan (finding 14)', () => {
  it('the reminder carries the owner business count', async () => {
    const t = engine('2026-12-10T10:00:00Z', { plan: 'monthly', businessCount: 1 });
    await runRenewalTick(t.deps);
    assert.deepEqual(t.sent, [{ variant: 'reminder_7', businessCount: 1 }]);
  });

  it('an owner already on the free plan gets no "period ended" mail', async () => {
    const t = engine('2026-12-18T09:00:00Z', { plan: 'free', businessCount: 1 }); // 12:00 Istanbul
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(t.sent, []);
    assert.equal(t.store.renewals[0].pendingMail, null);
  });

  it('a lapsed one-business owner is moved in the window instead of the "period ended" mail', async () => {
    const calls: string[] = [];
    const t = engine('2026-12-18T09:00:00Z', { plan: 'expired', businessCount: 1 }, async (userId): Promise<FreeMoveResult> => {
      calls.push(userId);
      return 'moved';
    });
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(calls, ['u1']);
    assert.deepEqual(t.sent, []);
    assert.equal(t.store.renewals[0].pendingMail, null);
  });

  it('several businesses: moved to the free plan too, no "panel access stopped" mail', async () => {
    const t = engine('2026-12-18T09:00:00Z', { plan: 'expired', businessCount: 3 }, async () => 'moved');
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(t.sent, []);
    assert.equal(t.store.renewals[0].pendingMail, null);
  });

  it('an owner that cannot be moved (inactive row) still gets the period-ended mail', async () => {
    const t = engine('2026-12-18T09:00:00Z', { plan: 'expired', businessCount: 1 }, async () => 'ineligible');
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(t.sent.map((m) => m.variant), ['period_ended']);
  });

  it('a failed move sends nothing and keeps the mail queued', async () => {
    const t = engine('2026-12-18T09:00:00Z', { plan: 'expired', businessCount: 1 }, async () => {
      throw new Error('db down');
    });
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(t.sent, []);
    assert.equal(t.store.renewals[0].pendingMail, 'period_ended');
  });

  it('nothing is moved or mailed outside 09:00–21:00 Istanbul', async () => {
    const calls: string[] = [];
    const t = engine('2026-12-17T21:25:00Z', { plan: 'expired', businessCount: 1 }, async (id) => {
      calls.push(id);
      return 'moved';
    }); // 00:25 Istanbul
    queuedPeriodEnded(t.store);
    await runRenewalTick(t.deps);
    assert.deepEqual(calls, []);
    assert.equal(t.store.renewals[0].pendingMail, 'period_ended');
  });
});

// ─── Finding 15: the notice is retried ───

function owner(over: Partial<FreePlanNoticeUser> = {}): FreePlanNoticeUser {
  return {
    id: 'u1',
    email: 'owner@example.com',
    name: 'Ayşe',
    locale: 'tr',
    isActive: true,
    role: 'restaurant_owner',
    plan: 'free',
    deactivatedAt: null,
    scheduledDeletionAt: null,
    ...over,
  };
}

describe('free plan notice retry (finding 15)', () => {
  it('a refused send is tried again once; the second success is recorded', async () => {
    const attempts: unknown[] = [];
    const waits: number[] = [];
    const recorded: RecordSentParams[] = [];
    const deps: FreePlanNoticeDeps = {
      loadUser: async () => owner(),
      alreadySent: async () => false,
      send: async (p) => {
        attempts.push(p);
        return attempts.length === 2;
      },
      recordSent: async (p) => {
        recorded.push(p);
      },
      appUrl: 'https://www.buaze.com',
      sleep: async (ms) => {
        waits.push(ms);
      },
    };
    assert.equal(await runFreePlanStartedNotice('u1', 'plan', deps, { offModules: ['menu'] }), 'sent');
    assert.equal(attempts.length, 2);
    assert.deepEqual(waits, [3000]);
    assert.deepEqual((attempts[0] as { offModules: string[] }).offModules, ['menu']);
    assert.equal(recorded.length, 1);
  });

  it('both attempts refused: failed, not recorded, ops told once', async () => {
    const failures: unknown[] = [];
    const deps: FreePlanNoticeDeps = {
      loadUser: async () => owner(),
      alreadySent: async () => false,
      send: async () => false,
      recordSent: async () => assert.fail('nothing to record'),
      appUrl: 'https://www.buaze.com',
      sleep: async () => {},
      onFailure: async (info) => {
        failures.push(info);
      },
    };
    assert.equal(await runFreePlanStartedNotice('u1', 'trial', deps), 'failed');
    assert.deepEqual(failures, [{ userId: 'u1', recipient: 'owner@example.com', locale: 'tr', reason: 'trial' }]);
  });

  it('failed rows: one retry per address, resends themselves skipped, modules read back', () => {
    assert.deepEqual(
      noticesToRetry([
        { recipient: 'a@example.test', metadata: { reason: 'plan', offModules: 'menu,externalPlatforms', catchUp: 1 } },
        { recipient: 'a@example.test', metadata: { reason: 'plan', offModules: 'menu,externalPlatforms' } },
        { recipient: 'a@example.test', metadata: { reason: 'plan', offModules: 'menu,externalPlatforms' } },
        // Real failed rows: `reason` is the send error, `lapse` carries the trial / plan reason.
        { recipient: 'b@example.test', metadata: { reason: 'resend_http_error', lapse: 'trial', offModules: '' } },
        { recipient: 'c@example.test', metadata: { reason: 'trial' } },
        { recipient: 'd@example.test', metadata: null },
        { recipient: 'e@example.test', metadata: { reason: 'resend_http_error' } },
      ]),
      [
        { email: 'a@example.test', reason: 'plan', offModules: ['menu', 'externalPlatforms'] },
        { email: 'b@example.test', reason: 'trial', offModules: [] },
        { email: 'c@example.test', reason: 'trial' },
        { email: 'd@example.test', reason: 'plan' },
        { email: 'e@example.test', reason: 'plan' },
      ],
    );
  });

  it('the catch-up resends a failed notice once and never twice', async () => {
    const now = new Date('2026-12-20T08:00:00Z');
    const log: RecordSentParams[] = [];
    const sends: unknown[] = [];
    let window: [Date, Date] | null = null;
    const noticeDeps: FreePlanNoticeDeps = {
      loadUser: async () => owner(),
      alreadySent: async (p) => log.some((l) => l.userId === p.userId && l.type === p.type),
      send: async (p) => {
        sends.push(p);
        return true;
      },
      recordSent: async (p) => {
        log.push(p);
      },
      appUrl: 'https://www.buaze.com',
      sleep: async () => {},
    };
    const catchUp = () =>
      runFreePlanNoticeCatchUp(now, {
        listFailed: async (since, before) => {
          window = [since, before];
          return [{ recipient: 'owner@example.com', metadata: { reason: 'plan', offModules: 'menu' } }];
        },
        findOwnerId: async (email) => (email === 'owner@example.com' ? 'u1' : null),
        notify: (userId, reason, opts) => runFreePlanStartedNotice(userId, reason, noticeDeps, opts),
        sleep: async () => {},
      });
    assert.deepEqual(await catchUp(), { retried: 1, sent: 1 });
    assert.deepEqual(await catchUp(), { retried: 0, sent: 0 }, 'already sent within the cooldown');
    assert.equal(sends.length, 1);
    assert.deepEqual(sends[0], {
      to: 'owner@example.com',
      locale: 'tr',
      firstName: 'Ayşe',
      reason: 'plan',
      pricingUrl: 'https://www.buaze.com/tr/pricing',
      offModules: ['menu'],
      catchUp: true,
    });
    assert.ok(window);
    const [since, before] = window as [Date, Date];
    assert.equal(now.getTime() - since.getTime(), FREE_PLAN_NOTICE_CATCH_UP_DAYS * 24 * 60 * 60_000);
    assert.equal(now.getTime() - before.getTime(), FREE_PLAN_NOTICE_CATCH_UP_MIN_AGE_MS);
  });
});

// ─── Finding 16: only the modules that were on are listed ───

describe('free plan notice: what turned off (finding 16)', () => {
  it('reads the switches that were on, minus the free plan modules', () => {
    // Başlangıç: menu + other platforms; everything else already off.
    const starter = [{ menuEnabled: true, externalPlatformsEnabled: true, pulseAiEnabled: false, aiAnalyticsEnabled: false, surveysEnabled: false, loyaltyEnabled: false, googleReviewManagementEnabled: false }];
    assert.deepEqual(modulesTurnedOff(starter), ['menu', 'externalPlatforms']);
    assert.deepEqual(modulesTurnedOff([]), []);
    assert.deepEqual(modulesTurnedOff(starter, ['menu']), ['externalPlatforms']);
    assert.deepEqual(
      modulesTurnedOff([{ menuEnabled: false }, { googleReviewManagementEnabled: true, pulseAiEnabled: true }]),
      ['googleReviews', 'pulseAi'],
    );
  });

  it('lines per module; Pulse AI and AI analytics share one only when both were on', () => {
    assert.deepEqual(freePlanOffItems('tr', ['menu', 'externalPlatforms']), FREE_PLAN_OFF_ITEMS.tr.slice(0, 2));
    assert.deepEqual(freePlanOffItems('tr', ['pulseAi']), ['Pulse AI yanıt taslakları']);
    assert.deepEqual(freePlanOffItems('en', ['aiAnalytics', 'googleReviews']), ['AI analytics', 'Replying to Google reviews from the panel']);
    assert.deepEqual(freePlanOffItems('en', ['pulseAi', 'aiAnalytics']), ['Pulse AI reply drafts and AI analytics']);
    assert.equal(FREE_PLAN_OFF_ITEMS.tr.length, 6, 'preview: what a trial owner loses');
    assert.match(freePlanOffItems('tr', ['attendance'])[0], /^Mesai takibi \(ücretli her üyelikte dahildir/);
  });

  it('a Başlangıç owner is not told that Pulse AI, surveys or the loyalty card turned off', async () => {
    const { text } = await renderFreePlanStarted(
      { firstName: 'Ayşe', reason: 'plan', pricingUrl: 'https://www.buaze.com/tr/pricing', offModules: ['menu', 'externalPlatforms'] },
      'tr',
    );
    assert.ok(text.includes('Kapanan modüller:'));
    assert.ok(text.includes('• QR menü: menünüz müşterilere artık gösterilmiyor.'));
    assert.ok(!text.includes('Pulse AI'));
    assert.ok(!text.includes('Anketler'));
    assert.ok(!text.includes('Sadakat kartı'));
  });

  it('nothing turned off: no card', async () => {
    const { html, text } = await renderFreePlanStarted(
      { firstName: null, reason: 'plan', pricingUrl: 'https://www.buaze.com/en/pricing', offModules: [] },
      'en',
    );
    assert.ok(!text.includes('Modules that turned off'));
    assert.ok(!html.includes('Modules that turned off'));
    assert.ok(text.includes('What the General plan includes'));
  });
});

// ─── Finding 17: the engine moves owners to the free plan inside the window only ───

describe('engine free plan sweep window (finding 17)', () => {
  function io(expired: number) {
    const moves: Date[] = [];
    return {
      moves,
      io: {
        expire: async () => expired,
        moveOwnersToFree: async (now: Date) => {
          moves.push(now);
        },
      },
    };
  }

  it('00:25 Istanbul: periods expire, nobody is moved or mailed', async () => {
    const t = io(2);
    assert.equal(await expireLapsedPeriods(new Date('2026-12-17T21:25:00Z'), t.io), 2);
    assert.equal(t.moves.length, 0);
  });

  it('13:25 Istanbul: the sweep runs after an expiry', async () => {
    const t = io(1);
    assert.equal(await expireLapsedPeriods(new Date('2026-12-17T10:25:00Z'), t.io), 1);
    assert.equal(t.moves.length, 1);
  });

  it('nothing expired: no sweep', async () => {
    const t = io(0);
    await expireLapsedPeriods(new Date('2026-12-17T10:25:00Z'), t.io);
    assert.equal(t.moves.length, 0);
  });

  it('a failing sweep does not break the expiry', async () => {
    const n = await expireLapsedPeriods(new Date('2026-12-17T10:25:00Z'), {
      expire: async () => 1,
      moveOwnersToFree: async () => {
        throw new Error('db down');
      },
    });
    assert.equal(n, 1);
  });
});
