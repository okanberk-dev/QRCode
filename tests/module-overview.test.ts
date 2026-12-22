import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildModuleOverview, type ModuleOverviewInput, type OverviewPlan } from '../src/lib/module-overview';
import { MODULE_ADDON_CATALOG } from '../src/lib/module-addons';
import { LEGACY_PLAN_CATALOG as PLAN_CATALOG } from './fixtures/legacy-plan-catalog';

/** "Modüller" page decisions (CLAUDE.md §5.2, §15.2). */

const NOW = new Date('2026-12-02T09:00:00Z');

const PLANS: OverviewPlan[] = PLAN_CATALOG.map((c) => ({
  id: c.key,
  name: c.nameTr,
  moduleKeys: [...c.moduleKeys],
  maxBusinesses: c.maxBusinesses,
  sortOrder: c.sortOrder,
  priceMonthly: c.priceUsd,
  tryPrices: {
    monthly: c.priceTry,
    listMonthly: c.priceTry,
    yearlyTotal: c.priceYearlyTry,
    yearlyMonthly: Math.round(c.priceYearlyTry / 12),
  },
  discount: { active: false, type: null, value: null, label: '', discountedMonthly: c.priceUsd },
  paymentProvider: c.contactSales ? 'manual' : 'paynkolay',
  checkout: c.contactSales ? null : { monthlyTry: c.priceTry, yearlyTry: c.priceYearlyTry },
  contactSales: c.contactSales,
  extraBusiness:
    c.maxExtraBusinesses && c.maxExtraBusinesses > 0
      ? { max: c.maxExtraBusinesses, tryMonthly: c.extraBusinessPriceTry, usdMonthly: c.extraBusinessPriceUsd }
      : null,
}));

const STARTER = PLAN_CATALOG.find((c) => c.key === 'starter')!;
const GROWTH = PLAN_CATALOG.find((c) => c.key === 'growth')!;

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

function cardSub(planKey: 'starter' | 'growth', addonModules: string[] = []): Pick<ModuleOverviewInput, 'user' | 'subscription' | 'currentPlan'> {
  const plan = planKey === 'starter' ? STARTER : GROWTH;
  return {
    user: { plan: 'monthly', trialEndsAt: null },
    subscription: {
      plan: 'monthly',
      status: 'active',
      source: 'paynkolay',
      subscriptionPlanId: plan.key,
      billingCycle: 'monthly',
      extraBusinesses: 0,
      addonModules,
    },
    currentPlan: {
      id: plan.key,
      name: plan.nameTr,
      moduleKeys: [...plan.moduleKeys],
      modulesManaged: true,
      paymentProvider: 'paynkolay',
      isActive: true,
    },
  };
}

const row = (o: ReturnType<typeof buildModuleOverview>, key: string) => o.rows.find((r) => r.key === key)!;

test('one row per module, catalogue order, page links and prices', () => {
  const o = buildModuleOverview(input({}));
  assert.deepEqual(
    o.rows.map((r) => r.key),
    ['googleReviews', 'pulseAi', 'aiAnalytics', 'menu', 'surveys', 'loyalty', 'externalPlatforms', 'attendance'],
  );
  assert.equal(row(o, 'loyalty').pageHref, '/tr/dashboard/loyalty');
  assert.equal(row(o, 'googleReviews').pageHref, '/tr/dashboard/google-profile');
  assert.equal(row(o, 'pulseAi').pageHref, '/tr/dashboard/feedbacks');
  assert.equal(row(o, 'loyalty').monthlyTry, 299);
  assert.equal(row(o, 'loyalty').yearlyTry, 2990);
  assert.match(row(o, 'loyalty').priceLabel ?? '', /₺\s?299\/ay/);
  // Not sold alone.
  assert.equal(row(o, 'googleReviews').monthlyTry, null);
  assert.equal(row(o, 'googleReviews').priceLabel, null);
  assert.deepEqual(row(o, 'loyalty').includedIn, ['Büyüme', 'Franchise']);
});

test('trial: every module on except Google, days left, cheaper route as the button', () => {
  const o = buildModuleOverview(input({}));
  assert.equal(o.isTrial, true);
  assert.equal(o.trialDaysLeft, 5);
  assert.equal(o.planName, null);
  for (const r of o.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'trial');

  // Loyalty: Başlangıç + Sadakat kartı (₺798) is cheaper than Büyüme (₺999).
  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.cta?.kind, 'buy');
  assert.match(loyalty.cta!.label, /^Başlangıç \+ Sadakat kartı · ₺\s?798\/ay$/);
  assert.equal(loyalty.cta!.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&modules=loyalty');
  assert.match(loyalty.note ?? '', /^Deneme bitince Büyüme ve Franchise paketlerinde ya da Başlangıç paketine aylık ₺\s?299 ile eklenerek kullanılır\.$/);

  // Menu is in every plan: the cheapest plan, no add-on.
  const menu = row(o, 'menu');
  assert.match(menu.cta!.label, /^Başlangıç paketini seçin · ₺\s?499\/ay$/);
  assert.equal(menu.cta!.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr');
  // The free plan is a plan too and has no menu: "every paid plan".
  assert.equal(menu.note, 'Deneme bitince tüm ücretli paketlerde açık kalır.');
  assert.equal(menu.everyPlan, true);
  assert.equal(loyalty.everyPlan, false);

  // Google: only in Franchise (contact sales), once Google opens access; a meeting, no price.
  const google = row(o, 'googleReviews');
  assert.equal(google.note, 'Franchise paketinde, Google erişimi açıldığında.');
  assert.deepEqual(google.cta, { kind: 'contact', label: 'Görüşme planla', href: '/tr/contact?konu=franchise' });
});

test('trial with three businesses: per-business prices, Başlangıç × 3 + module beats Büyüme × 3', () => {
  const o = buildModuleOverview(input({ ownedBusinesses: 3, review: true }));
  const loyalty = row(o, 'loyalty');
  // 3 × 499 + 299 = 1.796 < 3 × 999 = 2.997.
  assert.match(loyalty.cta!.label, /^Başlangıç \+ Sadakat kartı · ₺\s?1\.796\/ay$/);
  assert.match(loyalty.cta!.href, /^\/billing\/tr\/checkout\?planId=starter&cycle=monthly&extra=2&modules=loyalty$/);
  // Pulse AI: Başlangıç × 3 + 249 = 1.746, still cheaper than Büyüme.
  assert.match(row(o, 'pulseAi').cta!.label, /^Başlangıç \+ /);
});

test('more businesses than a card plan covers: Franchise meeting', () => {
  const o = buildModuleOverview(input({ ownedBusinesses: 11 }));
  assert.deepEqual(row(o, 'loyalty').cta, { kind: 'contact', label: 'Görüşme planla', href: '/tr/contact?konu=franchise' });
});

test('trial without a card plan: the button opens the pricing page', () => {
  const o = buildModuleOverview(input({ plans: PLANS.map((p) => ({ ...p, checkout: null })) }));
  assert.deepEqual(row(o, 'loyalty').cta, { kind: 'plans', label: 'Paketleri görün', href: '/tr/pricing' });
});

test('English trial: USD prices', () => {
  const o = buildModuleOverview(input({ locale: 'en', plans: PLANS.map((p) => ({ ...p, name: p.id === 'starter' ? 'Starter' : p.id === 'growth' ? 'Growth' : 'Franchise', tryPrices: null })) }));
  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.priceLabel, '$6/mo');
  assert.equal(loyalty.cta!.label, 'Starter + Loyalty card · $16/mo');
  assert.equal(loyalty.note, 'After the trial it is included in the Growth and Franchise plans, or can be added to the Starter plan for $6/mo.');
  assert.equal(row(o, 'menu').note, 'After the trial it stays on in every paid plan.');
});

test('English locked notes: no "choose a plan" lead unless every paid plan has it', () => {
  const o = buildModuleOverview(
    input({
      locale: 'en',
      user: { plan: 'free', trialEndsAt: null },
      plans: PLANS.map((p) => ({ ...p, name: p.id === 'starter' ? 'Starter' : p.id === 'growth' ? 'Growth' : 'Franchise', tryPrices: null })),
    }),
  );
  assert.equal(row(o, 'loyalty').note, 'Included in the Growth and Franchise plans, or add it to the Starter plan for $6/mo.');
  assert.equal(row(o, 'menu').note, 'Opens with any paid plan.');
});

test('free plan and ended trial: locked, opens with a plan', () => {
  for (const user of [
    { plan: 'free', trialEndsAt: null },
    { plan: 'trial', trialEndsAt: new Date(NOW.getTime() - 86_400_000) },
    { plan: 'expired', trialEndsAt: null },
  ]) {
    const o = buildModuleOverview(input({ user }));
    assert.equal(o.isTrial, false);
    assert.equal(o.trialDaysLeft, null);
    for (const r of o.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'locked');
    // Başlangıç alone does not open it, so no "choose a plan" lead.
    assert.match(row(o, 'loyalty').note ?? '', /^Büyüme ve Franchise paketlerinde var; Başlangıç paketine aylık ₺\s?299 ile eklenebilir\.$/);
    assert.equal(row(o, 'menu').note, 'Ücretli bir paket seçtiğinizde açılır; tüm ücretli paketlerde var.');
    assert.equal(row(o, 'loyalty').cta?.kind, 'buy');
  }
  assert.equal(buildModuleOverview(input({ user: { plan: 'free', trialEndsAt: null } })).planName, 'Genel');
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

test('card owner on Başlangıç: included, add-on, available, not sold', () => {
  const o = buildModuleOverview(input(cardSub('starter', ['loyalty'])));
  assert.equal(o.planName, 'Başlangıç');
  assert.equal(o.isTrial, false);

  const menu = row(o, 'menu');
  assert.equal(menu.status, 'included');
  assert.equal(menu.cta, null);

  const loyalty = row(o, 'loyalty');
  assert.equal(loyalty.status, 'addon');
  assert.equal(loyalty.cta?.kind, 'manage');
  assert.equal(loyalty.cta?.label, 'Ek modülü kaldırın');
  assert.equal(loyalty.cta?.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr');
  assert.match(loyalty.note ?? '', /yeni dönem/);

  const pulse = row(o, 'pulseAi');
  assert.equal(pulse.status, 'available');
  assert.equal(pulse.cta?.kind, 'buy');
  assert.match(pulse.cta!.label, /^Ekleyin · ₺\s?249\/ay$/);
  // Keeps the current add-on and adds this one.
  assert.equal(pulse.cta!.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&modules=pulseAi,loyalty');

  assert.equal(row(o, 'googleReviews').status, 'access_gated');
});

test('card owner: a module that is not sold alone but a bigger plan has', () => {
  const rows = MODULE_ADDON_CATALOG.map((r) => (r.key === 'surveys' ? { ...r, isActive: false } : r));
  const o = buildModuleOverview(input({ ...cardSub('starter'), addonRows: rows }));
  const surveys = row(o, 'surveys');
  assert.equal(surveys.status, 'not_sold');
  assert.equal(surveys.note, 'Büyüme ve Franchise paketlerinde var.');
  assert.deepEqual(surveys.cta, { kind: 'plans', label: 'Paketinizi değiştirin', href: '/tr/dashboard/account?section=billing' });
});

test('card owner on Büyüme: everything but Google is included', () => {
  const o = buildModuleOverview(input(cardSub('growth')));
  for (const r of o.rows) assert.equal(r.status, r.key === 'googleReviews' ? 'access_gated' : 'included');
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

test('team members and viewers: same statuses, no buttons, the owner adds it', () => {
  const trial = buildModuleOverview(input({ role: 'team' }));
  assert.equal(trial.role, 'team');
  assert.equal(row(trial, 'loyalty').status, 'trial');
  for (const r of trial.rows) assert.equal(r.cta, null);
  assert.match(row(trial, 'loyalty').note ?? '', /İşletme sahibi ekleyebilir\.$/);

  const card = buildModuleOverview(input({ ...cardSub('starter'), role: 'viewer' }));
  assert.equal(row(card, 'pulseAi').status, 'available');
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
        name: 'Zincir',
        moduleKeys: [...PLAN_CATALOG.find((c) => c.key === 'scale')!.moduleKeys],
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
  assert.match(pulse.note ?? '', /^Deneme sonuna kadar açık; sonra aylık ₺\s?249 ile ekleyebilirsiniz\.$/);
  assert.equal(pulse.cta?.kind, 'buy');
  assert.equal(pulse.cta!.href, '/api/billing/paynkolay/checkout?planId=starter&cycle=monthly&locale=tr&modules=pulseAi,loyalty');
  assert.equal(row(o, 'googleReviews').status, 'access_gated');
});

test('package paid during the trial: not sold alone → the plans that have it; English', () => {
  const trialEndsAt = new Date(NOW.getTime() + 2 * 86_400_000);
  const rows = MODULE_ADDON_CATALOG.map((r) => (r.key === 'surveys' ? { ...r, isActive: false } : r));
  const base = cardSub('starter');
  const tr = buildModuleOverview(input({ ...base, user: { plan: 'monthly', trialEndsAt }, addonRows: rows }));
  assert.equal(row(tr, 'surveys').status, 'trial');
  assert.equal(row(tr, 'surveys').note, 'Deneme sonuna kadar açık; sonra Büyüme ve Franchise paketlerinde var.');
  const en = buildModuleOverview(input({ ...base, locale: 'en', user: { plan: 'monthly', trialEndsAt } }));
  assert.match(row(en, 'pulseAi').note ?? '', /^On until the trial ends; then you can add it for /);
});

test('package paid during the trial: once the trial has ended the package applies as usual', () => {
  const base = cardSub('starter');
  const o = buildModuleOverview(input({ ...base, user: { plan: 'monthly', trialEndsAt: new Date(NOW.getTime() - 60_000) } }));
  assert.equal(o.isTrial, false);
  assert.equal(o.trialDaysLeft, null);
  assert.equal(row(o, 'pulseAi').status, 'available');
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
  assert.equal(row(o, 'loyalty').cta?.kind, 'buy');
  assert.equal(row(o, 'loyalty').activeIn, undefined);

  // Google replies not open for this workspace yet: say so.
  const gated = buildModuleOverview(input({ user: free, switchCoverage: { total: 1, on: { googleReviews: 1 } } }));
  assert.equal(row(gated, 'googleReviews').status, 'active');
  assert.match(row(gated, 'googleReviews').note ?? '', /Google erişimi açıldığında/);
});

test('switched on in some businesses: in use, the button stays for the rest', () => {
  const o = buildModuleOverview(input({ ...cardSub('starter'), ownedBusinesses: 3, switchCoverage: { total: 3, on: { pulseAi: 1 } } }));
  const pulse = row(o, 'pulseAi');
  assert.equal(pulse.status, 'active');
  assert.deepEqual(pulse.activeIn, { on: 1, total: 3 });
  assert.equal(pulse.cta?.kind, 'buy');
  assert.equal(
    pulse.note,
    'Paketinizde olmadığı için bir sonraki ödemede ya da yeni işletme eklediğinizde kapanır. Ekleyince tüm işletmelerinizde açılır.',
  );
  // A package that manages modules rewrites the switch at the next payment: the button stays.
  const all = buildModuleOverview(input({ ...cardSub('starter'), ownedBusinesses: 2, switchCoverage: { total: 2, on: { pulseAi: 2 } } }));
  assert.equal(row(all, 'pulseAi').status, 'active');
  assert.equal(row(all, 'pulseAi').cta?.kind, 'buy');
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

test('team member: an in-use module has no button; partial coverage says the owner can add it', () => {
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
  assert.match(row(partial, 'pulseAi').note ?? '', /İşletme sahibi ekleyebilir\.$/);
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
