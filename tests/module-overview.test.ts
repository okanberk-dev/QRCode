import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModuleOverview, type ModuleOverviewInput, type OverviewPlan } from '../src/lib/module-overview';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { LEGACY_PLAN_CATALOG } from './fixtures/legacy-plan-catalog';
import { GENEL_ROW, planRow, salePlans } from './fixtures/sale-plans';

/** "Modüller" page decisions (CLAUDE.md §5.2, §15.2). */

const NOW = new Date('2026-12-02T09:00:00Z');

const PLANS: OverviewPlan[] = salePlans('tr');
const PLANS_EN: OverviewPlan[] = salePlans('en');

const STARTER = LEGACY_PLAN_CATALOG.find((c) => c.key === 'starter')!;

function input(over: Partial<ModuleOverviewInput>): ModuleOverviewInput {
  return {
    locale: 'tr',
    role: 'owner',
    user: { plan: 'trial', trialEndsAt: new Date(NOW.getTime() + 5 * 86_400_000) },
    subscription: null,
    currentPlan: null,
    plans: PLANS,
    addonRows: MODULE_ADDON_CATALOG,
    ownedBusinesses: 1,
    review: false,
    now: NOW,
    ...over,
  };
}

/** A card-paid subscription: a plan on sale, the retired Başlangıç (menu + other platforms) or Genel (no module). */
function cardSub(
  planKey: 'standard' | 'premium' | 'starter' | 'genel',
  addonModules: string[] = [],
): Pick<ModuleOverviewInput, 'user' | 'subscription' | 'currentPlan'> {
  const plan = planKey === 'starter' ? STARTER : planKey === 'genel' ? GENEL_ROW : planRow(planKey);
  return {
    user: { plan: 'monthly', trialEndsAt: null },
    subscription: {
      plan: 'monthly',
      status: 'active',
      source: 'paynkolay',
      subscriptionPlanId: planKey,
      billingCycle: 'monthly',
      extraBusinesses: 0,
      addonModules,
    },
    currentPlan: {
      id: planKey,
      name: plan.nameTr,
      priceTry: plan.priceTry,
      moduleKeys: [...plan.moduleKeys],
      modulesManaged: true,
      paymentProvider: 'paynkolay',
    },
  };
}

const row = (o: ReturnType<typeof buildModuleOverview>, key: string) => o.rows.find((r) => r.key === key)!;

test('one row per module, catalogue order, page links, no price of its own', () => {
  const o = buildModuleOverview(input({}));
  assert.deepEqual(
    o.rows.map((r) => r.key),
    ['googleReviews', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'externalPlatforms', 'attendance'],
  );
  assert.equal(row(o, 'loyalty').pageHref, '/tr/dashboard/loyalty');
  assert.equal(row(o, 'googleReviews').pageHref, '/tr/dashboard/google-profile');
  assert.equal(row(o, 'pulseAi').pageHref, '/tr/dashboard/feedbacks');
  for (const r of o.rows) assert.equal(r.priceLabel, null, r.key);
  assert.deepEqual(row(o, 'loyalty').includedIn, ['Premium']);
  assert.deepEqual(row(o, 'googleReviews').includedIn, ['Franchise'], 'the meeting plan only when no priced plan has it');
});

test('trial: every module on except Google, days left, the plan that keeps it', () => {
  const o = buildModuleOverview(input({}));
  assert.equal(o.account, 'trial');
  assert.equal(o.isTrial, true);
  assert.equal(o.trialDaysLeft, 5);
  assert.equal(o.planName, null);
  for (const r of o.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'trial');

  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.cta, null, 'plans are chosen in the basket, never from a row');
  assert.equal(loyalty.note, 'Deneme bitince Premium paketinde açık kalır.');
  assert.equal(loyalty.everyPlan, false);

  const menu = row(o, 'menu');
  assert.equal(menu.note, 'Deneme bitince paketlerin hepsinde açık kalır.');
  assert.equal(menu.everyPlan, true);

  // Google: only in Franchise (contact sales), once Google opens access; a meeting, no price.
  const google = row(o, 'googleReviews');
  assert.equal(google.note, 'Google erişimi açıldığında kullanılır.');
  assert.deepEqual(google.cta, { kind: 'contact', label: 'Görüşme planla', href: '/tr/contact?konu=franchise' });
});

test('more businesses than a card plan covers: Franchise meeting', () => {
  const o = buildModuleOverview(input({ ownedBusinesses: 11 }));
  assert.equal(o.basket, null);
  assert.equal(o.needsMeeting, true);
  assert.equal(buildModuleOverview(input({ ownedBusinesses: 10 })).needsMeeting, false);
  assert.equal(buildModuleOverview(input({ ownedBusinesses: 11, role: 'team' })).needsMeeting, false);
  assert.deepEqual(row(o, 'loyalty').cta, { kind: 'contact', label: 'Görüşme planla', href: '/tr/contact?konu=franchise' });
});

test('English: plan names', () => {
  const trial = buildModuleOverview(input({ locale: 'en', plans: PLANS_EN }));
  assert.equal(row(trial, 'loyalty').note, 'After the trial it stays on in the Premium plan.');
  assert.equal(row(trial, 'menu').note, 'After the trial it stays on in every plan.');
  const free = buildModuleOverview(input({ locale: 'en', plans: PLANS_EN, user: { plan: 'free', trialEndsAt: null } }));
  assert.equal(row(free, 'loyalty').note, 'Included in the Premium plan.');
  assert.equal(row(free, 'menu').note, 'Included in every plan.');
  assert.equal(free.planName, 'Free use');
});

test('free use and ended trial: locked, opens with a plan', () => {
  for (const user of [
    { plan: 'free', trialEndsAt: null },
    { plan: 'trial', trialEndsAt: new Date(NOW.getTime() - 86_400_000) },
    { plan: 'expired', trialEndsAt: null },
  ]) {
    const o = buildModuleOverview(input({ user }));
    assert.equal(o.isTrial, false);
    assert.equal(o.trialDaysLeft, null);
    for (const r of o.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'locked');
    assert.equal(row(o, 'loyalty').note, 'Premium paketinde var.');
    assert.equal(row(o, 'menu').note, 'Paketlerin hepsinde var.');
    assert.equal(o.account, user.plan === 'free' ? 'free' : 'none');
  }
  assert.equal(buildModuleOverview(input({ user: { plan: 'free', trialEndsAt: null } })).planName, 'Ücretsiz kullanım');
});

test('a free-plan owner with a leftover subscription row is still locked', () => {
  const o = buildModuleOverview(
    input({
      user: { plan: 'free', trialEndsAt: null },
      subscription: { ...cardSub('starter').subscription!, status: 'expired' },
      currentPlan: cardSub('starter').currentPlan,
    }),
  );
  assert.equal(row(o, 'menu').status, 'locked');
});

test('an earlier buyer: included, held add-on with its price, the plan for the rest', () => {
  const o = buildModuleOverview(input(cardSub('starter', ['loyalty'])));
  assert.equal(o.planName, 'Başlangıç');
  assert.equal(o.account, 'card');
  assert.equal(o.isTrial, false);
  assert.equal(row(o, 'menu').status, 'included');
  assert.equal(row(o, 'menu').cta, null);

  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.status, 'addon');
  assert.match(loyalty.priceLabel ?? '', /^₺\s?299\/ay$/);
  assert.equal(loyalty.cta?.kind, 'manage');
  assert.equal(loyalty.cta?.label, 'Ek modülü kaldırın');
  assert.equal(loyalty.cta?.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr');
  assert.match(loyalty.note ?? '', /yeni dönem/);

  const pulse = row(o, 'pulseAi');
  assert.equal(pulse.status, 'not_sold');
  assert.equal(pulse.priceLabel, null, 'a module that cannot be bought shows no price');
  assert.equal(pulse.note, 'Premium paketinde var.');
  assert.equal(pulse.cta, null);
  assert.equal(row(o, 'googleReviews').status, 'access_gated');
});

test('a Genel subscriber keeps the modules they bought', () => {
  const o = buildModuleOverview(input(cardSub('genel', ['menu', 'loyalty'])));
  assert.equal(o.planName, 'Genel');
  assert.equal(row(o, 'menu').status, 'addon');
  assert.equal(row(o, 'loyalty').status, 'addon');
  assert.equal(row(o, 'attendance').status, 'included');
  assert.equal(row(o, 'surveys').status, 'not_sold');
  assert.match(row(o, 'surveys').note ?? '', /^Paketlerin hepsinde var\.$/);
});

test('card owner on Standart is pointed at Premium; Premium has everything but Google', () => {
  const standard = buildModuleOverview(input(cardSub('standard')));
  for (const key of ['menu', 'surveys', 'externalPlatforms', 'attendance']) assert.equal(row(standard, key).status, 'included', key);
  assert.match(row(standard, 'loyalty').note ?? '', /^Premium paketinde var\.$/);
  const premium = buildModuleOverview(input(cardSub('premium')));
  for (const r of premium.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'included');
});

test('manual package and failed payment: where the account stands', () => {
  const base = cardSub('standard');
  const account = (over: object) => buildModuleOverview(input({ ...base, subscription: { ...base.subscription!, ...over } })).account;
  assert.equal(account({ source: 'manual' }), 'contract');
  assert.equal(account({ status: 'past_due' }), 'past_due');
});

test('manual package: included or write to us', () => {
  const base = cardSub('starter');
  const o = buildModuleOverview(
    input({ ...base, subscription: { ...base.subscription!, source: 'manual' }, currentPlan: { ...base.currentPlan!, paymentProvider: 'manual' } }),
  );
  assert.equal(row(o, 'menu').status, 'included');
  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.status, 'not_sold');
  assert.equal(loyalty.cta?.kind, 'contact');
  assert.match(loyalty.cta!.href, /^mailto:support@buaze\.com\?subject=/);
});

test('a package that does not manage modules follows the business switches', () => {
  const base = cardSub('starter');
  const o = buildModuleOverview(
    input({
      ...base,
      subscription: { ...base.subscription!, source: 'manual' },
      currentPlan: { ...base.currentPlan!, moduleKeys: [], modulesManaged: false, paymentProvider: 'manual' },
      enabledModules: ['loyalty', 'menu'],
    }),
  );
  assert.equal(row(o, 'loyalty').status, 'included');
  assert.equal(row(o, 'pulseAi').status, 'not_sold');
});

test('team members and viewers: same statuses, no buttons, the owner chooses the plan', () => {
  const trial = buildModuleOverview(input({ role: 'team' }));
  assert.equal(trial.role, 'team');
  assert.equal(row(trial, 'loyalty').status, 'trial');
  for (const r of trial.rows) assert.equal(r.cta, null);
  assert.match(row(trial, 'loyalty').note ?? '', /Paketi işletme sahibi seçer\.$/);

  const card = buildModuleOverview(input({ ...cardSub('starter'), role: 'viewer' }));
  assert.equal(row(card, 'pulseAi').status, 'not_sold');
  assert.equal(row(card, 'pulseAi').cta, null);
  assert.equal(row(card, 'menu').note, null);
});

test('Google review management: included only in the package that has it', () => {
  const o = buildModuleOverview(
    input({
      user: { plan: 'monthly', trialEndsAt: null },
      subscription: { ...cardSub('starter').subscription!, subscriptionPlanId: 'scale' },
      currentPlan: {
        id: 'scale',
        name: 'Franchise',
        priceTry: 0,
        moduleKeys: [...planRow('scale').moduleKeys],
        modulesManaged: true,
        paymentProvider: 'paynkolay',
      },
    }),
  );
  const google = row(o, 'googleReviews');
  assert.equal(google.status, 'included');
  assert.match(google.note ?? '', /Google erişimi/);
  assert.equal(google.cta, null);
});

test('package paid during the trial: in trial until the trial end, other modules say what follows', () => {
  const trialEndsAt = new Date(NOW.getTime() + 4 * 86_400_000 + 3_600_000);
  const base = cardSub('starter', ['loyalty']);
  const o = buildModuleOverview(input({ ...base, user: { plan: 'monthly', trialEndsAt } }));
  assert.equal(o.isTrial, true);
  assert.equal(o.trialDaysLeft, 5);
  assert.equal(o.planName, 'Başlangıç');
  assert.equal(row(o, 'menu').status, 'included');
  assert.equal(row(o, 'loyalty').status, 'addon');
  const pulse = row(o, 'pulseAi');
  assert.equal(pulse.status, 'trial');
  assert.equal(pulse.note, 'Deneme sonuna kadar açık; sonra Premium paketinde var.');
  assert.equal(o.account, 'card');
  assert.equal(row(o, 'googleReviews').status, 'access_gated');
  const en = buildModuleOverview(input({ ...base, locale: 'en', plans: PLANS_EN, user: { plan: 'monthly', trialEndsAt } }));
  assert.equal(row(en, 'pulseAi').note, 'On until the trial ends; after that it is included in the Premium plan.');
});

test('package paid during the trial: once the trial has ended the package applies as usual', () => {
  const o = buildModuleOverview(input({ ...cardSub('standard'), user: { plan: 'monthly', trialEndsAt: new Date(NOW.getTime() - 60_000) } }));
  assert.equal(o.isTrial, false);
  assert.equal(o.trialDaysLeft, null);
  assert.equal(row(o, 'pulseAi').status, 'not_sold');
});

test('a module already switched on in the business: "Kullanılıyor", nothing to buy', () => {
  const free = { plan: 'free', trialEndsAt: null };
  const o = buildModuleOverview(
    input({ user: free, switchCoverage: { total: 1, on: { menu: 1, googleReviews: 1 } }, googleRepliesReady: true }),
  );
  const menu = row(o, 'menu');
  assert.equal(menu.status, 'active');
  assert.deepEqual(menu.activeIn, { on: 1, total: 1 });
  assert.equal(menu.cta, null);
  assert.equal(menu.note, null);
  const google = row(o, 'googleReviews');
  assert.equal(google.status, 'active');
  assert.equal(google.cta, null);
  assert.equal(google.note, null);
  // Not switched on: unchanged.
  assert.equal(row(o, 'loyalty').status, 'locked');
  assert.equal(row(o, 'loyalty').activeIn, undefined);

  // Google replies not open for this workspace yet: say so.
  const gated = buildModuleOverview(input({ user: free, switchCoverage: { total: 1, on: { googleReviews: 1 } } }));
  assert.equal(row(gated, 'googleReviews').status, 'active');
  assert.match(row(gated, 'googleReviews').note ?? '', /Google erişimi açıldığında/);
});

test('switched on in some businesses: in use, a plan opens it for the rest', () => {
  const o = buildModuleOverview(input({ ...cardSub('starter'), ownedBusinesses: 3, switchCoverage: { total: 3, on: { pulseAi: 1 } } }));
  const pulse = row(o, 'pulseAi');
  assert.equal(pulse.status, 'active');
  assert.deepEqual(pulse.activeIn, { on: 1, total: 3 });
  assert.equal(
    pulse.note,
    'Paketinizde olmadığı için bir sonraki ödemede ya da yeni işletme eklediğinizde kapanır. İçinde olduğu paketi seçince bütün işletmelerinizde açılır.',
  );
  // A package that manages modules rewrites the switch at the next payment.
  const all = buildModuleOverview(input({ ...cardSub('starter'), ownedBusinesses: 2, switchCoverage: { total: 2, on: { pulseAi: 2 } } }));
  assert.equal(row(all, 'pulseAi').status, 'active');
  assert.equal(
    row(all, 'pulseAi').note,
    'Paketinizde olmadığı için bir sonraki ödemede ya da yeni işletme eklediğinizde kapanır.',
  );
});

test('package, add-on and trial rows keep their own status when switched on', () => {
  const on = { total: 1, on: { menu: 1, loyalty: 1, pulseAi: 1 } };
  const card = buildModuleOverview(input({ ...cardSub('starter', ['loyalty']), switchCoverage: on }));
  assert.equal(row(card, 'menu').status, 'included');
  assert.equal(row(card, 'loyalty').status, 'addon');
  const trial = buildModuleOverview(input({ switchCoverage: on }));
  assert.equal(row(trial, 'pulseAi').status, 'trial');
});

test('team member: an in-use module has no button; partial coverage says the owner chooses the plan', () => {
  const full = buildModuleOverview(
    input({ role: 'team', user: { plan: 'free', trialEndsAt: null }, switchCoverage: { total: 1, on: { menu: 1 } } }),
  );
  assert.equal(row(full, 'menu').status, 'active');
  assert.equal(row(full, 'menu').cta, null);
  assert.equal(row(full, 'menu').note, null);
  const partial = buildModuleOverview(
    input({ ...cardSub('starter'), role: 'team', ownedBusinesses: 2, switchCoverage: { total: 2, on: { pulseAi: 1 } } }),
  );
  assert.equal(row(partial, 'pulseAi').cta, null);
  assert.match(row(partial, 'pulseAi').note ?? '', /Paketi işletme sahibi seçer\.$/);
});

test('package, add-on or trial module switched off everywhere: "Kapalı", write to us', () => {
  const card = buildModuleOverview(
    input({ ...cardSub('starter', ['loyalty']), ownedBusinesses: 2, switchCoverage: { total: 2, on: { pulseAi: 1 } } }),
  );
  const menu = row(card, 'menu');
  assert.equal(menu.status, 'switched_off');
  assert.equal(menu.offFrom, 'included');
  assert.equal(menu.note, 'Paketinizde var, ama şu an işletmenizde kapalı. Açtırmak için bize yazın.');
  assert.equal(menu.cta?.kind, 'contact');
  const loyalty = row(card, 'loyalty');
  assert.equal(loyalty.status, 'switched_off');
  assert.equal(loyalty.offFrom, 'addon');

  const trial = buildModuleOverview(input({ switchCoverage: { total: 1, on: { menu: 1 } } }));
  assert.equal(row(trial, 'menu').status, 'trial');
  assert.equal(row(trial, 'surveys').status, 'switched_off');
  assert.equal(row(trial, 'surveys').offFrom, 'trial');

  // On in at least one business: unchanged. No coverage data: unchanged.
  const partial = buildModuleOverview(input({ ...cardSub('starter'), switchCoverage: { total: 2, on: { menu: 1 } } }));
  assert.equal(row(partial, 'menu').status, 'included');
  assert.equal(row(buildModuleOverview(input(cardSub('starter'))), 'menu').status, 'included');

  // Team member: the owner asks, not "write to us".
  const team = buildModuleOverview(input({ ...cardSub('starter'), role: 'team', switchCoverage: { total: 1, on: {} } }));
  assert.equal(row(team, 'menu').note, 'Paketinizde var, ama şu an işletmenizde kapalı. İşletme sahibi açtırabilir.');
  assert.equal(row(team, 'menu').cta, null);
});

test('admin-billed (manual) subscription: no add-on rows', () => {
  const base = cardSub('starter', ['loyalty']);
  const o = buildModuleOverview(
    input({ ...base, subscription: { ...base.subscription!, source: 'manual' }, currentPlan: { ...base.currentPlan!, paymentProvider: 'manual' } }),
  );
  assert.notEqual(row(o, 'loyalty').status, 'addon');
  assert.equal(row(o, 'menu').status, 'included');
});
