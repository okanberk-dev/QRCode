'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Building2, Check, Minus, Plus, Sparkles } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import {
  FRANCHISE_CONTACT_PATH,
  SELF_SERVE_MAX_BUSINESSES,
  businessCountLabel,
  extraBusinessYearlyPrice,
} from '@/lib/plan-catalog';
import { effectiveMonthlyPrice, extrasNeeded, formatAddonPrice } from '@/lib/plan-offer';
import {
  addonModulesMonthlyTry,
  addonOffersForPlan,
  addonYearlyPrice,
  clampAddonModules,
  parseAddonModulesParam,
  type ModuleAddonOffer,
  type ModuleAddonRow,
} from '@/lib/module-addons';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import { moduleBody, moduleName } from '@/lib/module-addon-copy';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';

interface Props {
  locale: 'tr' | 'en';
  plans: PublicPlan[];
  /**
   * Add-on module prices (getModuleAddonRows, CLAUDE.md §5.2, §15.2). A
   * signed-in owner keeps the add-ons they pay for when they continue with a
   * plan that does not include them; the button price counts them.
   */
  addonRows?: readonly ModuleAddonRow[];
}

/** Add-ons a public plan can carry (only card-paid plans that manage modules). */
function planAddonOffers(p: PublicPlan, rows: readonly ModuleAddonRow[]): ModuleAddonOffer[] {
  return addonOffersForPlan(
    { moduleKeys: p.moduleKeys, modulesManaged: p.modulesManaged ?? p.moduleKeys.length > 0, paymentProvider: p.paymentProvider },
    rows,
  );
}

type Billing = 'monthly' | 'yearly';

const COPY = {
  tr: {
    heading: 'Paket seçenekleri',
    billingLabel: 'Ödeme dönemi',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    perMonth: '/ay',
    vatIncluded: ' · KDV dahil',
    free: 'Ücretsiz',
    recommended: 'ÖNERİLEN',
    trial: '14 gün ücretsiz deneyin',
    subscribe: 'Kartla öde',
    continuePlan: (price: string) => `Bu paketle devam et · ${price}`,
    yearlyContact: 'Yıllık ödeme için bize yazın',
    contactFallback: 'Bize yazın',
    toPanel: 'Panele dönün',
    teamNote: 'Ödemeyi hesap sahibi yapar.',
    tooSmall: (owned: number, max: number) => `${owned} işletmeniz var; bu paket en çok ${max} işletme kapsar`,
    businessCount: 'İşletme sayısı',
    fewer: 'Bir işletme azalt',
    more: 'Bir işletme ekle',
    countUnit: (n: number) => `${n} işletme`,
    included: (n: number) => `Pakete ${n} işletme dahil.`,
    extraLine: (price: string, max: number) => `Ek işletme: ${price}/ay (en çok +${max})`,
    ownedNote: (n: number) => `${n} işletmenize göre seçildi.`,
    keptNote: (n: number) => `Şu an +${n} ek işletme için ödüyorsunuz.`,
    addonsKept: (names: string) => `Şu an ödediğiniz ek modüller seçili geldi: ${names}.`,
    addonsTitle: 'Ek modül ekleyin',
    addonsHint: 'Bu pakette olmayan modülü seçin; paketle birlikte ödenir ve tüm işletmelerinizde açılır.',
    addonsHintTrial:
      '14 günlük denemede bu modüller de açıktır. Deneme bitince bu pakette olmayanı seçip paketle birlikte ödersiniz.',
    addonsHintTrialOwner:
      'Denemenizde bu modüller de açık. Deneme sırasında ödeme yaparsanız modüllerin hepsi deneme sonuna kadar açık kalır; paketiniz ve seçtiğiniz ek modüller deneme bitince başlar.',
    addonChip: (name: string, price: string) => `${name} · ${price}/ay`,
    addonsIncluded: (price: string, yearly: boolean) =>
      `Seçtiğiniz ek modüller fiyata dahil: +${price}${yearly ? '/yıl' : '/ay'}`,
    flowTitle: 'Nasıl işler?',
    flowSteps: [
      { title: '14 gün tüm modüller açık', body: 'Kart istemeden deneyin: menü, Pulse AI, sadakat kartı, anketler ve diğer platformlar dahil.' },
      { title: 'Sonra Genel pakette devam', body: 'Deneme bitince hesabınız ücretsiz Genel pakete geçer: işletmeleriniz açık kalır, yorumlar Google\'a yönlendirilir. Verileriniz silinmez.' },
      { title: 'Modülleri tek tek ekleyin', body: 'Yalnız kullandığınız modül için ödersiniz; eklediğiniz modül tüm işletmelerinizde açılır.' },
    ],
    freeCta: 'Ücretsiz başlayın',
    freeBaseIncluded: (price: string, max: number) => `1 işletme ücretsiz. Ek işletme: ${price}/ay (en çok +${max}).`,
    freeBasePick: 'Modül ya da işletme seçin',
    freeBasePickNote: 'Genel paket ücretsizdir; yalnız seçtiğiniz modüller ve ek işletmeler ödenir.',
    addonsTitleFree: 'Modül ekleyin',
    addonsHintFree: 'İstediğiniz modülü seçin; aylık ödenir ve tüm işletmelerinizde açılır.',
    preInfo: {
      before: 'Ödemeye geçerek ',
      contract: 'Mesafeli Hizmet Sözleşmesi’ni',
      middle: ' ve ',
      refund: 'İade ve İptal Politikası’nı',
      after: ' kabul edersiniz.',
    },
    flatBadge: (n: number) => `%${n} indirim`,
    upToBadge: (n: number) => `En fazla %${n} indirim`,
    twoMonthsFree: '2 ay ücretsiz',
    listPrice: 'Liste fiyatı',
    yearlyTotal: (v: string) => `Yıllık toplam ${v}`,
    yearlySaving: (n: number) => `aylık ödemeye göre %${n} daha az`,
    enterprise: (n: number) => `${n} işletmeden fazlası ya da franchise yapınız için görüşme planlayın; fiyatı şube sayınıza göre birlikte belirleyelim.`,
    perBusiness: '/ işletme / ay',
    perBusinessShort: 'işletme başına',
    totalLabel: 'Toplam',
    totalMonthly: (count: string, v: string) => `${count} · ${v}/ay`,
    totalYearly: (count: string, v: string) => `${count} · ${v}/yıl`,
    perBusinessNote: (unit: string, max: number) =>
      `Her işletme ${unit}/ay eklenir. ${max} işletmeden fazlası için Franchise.`,
    franchiseBadge: 'KURUMSAL',
    franchisePrice: 'Size özel fiyat',
    franchiseSub: 'Şube sayınıza ve ihtiyacınıza göre görüşmede belirlenir.',
    franchiseCta: 'Görüşme planlayın',
    franchiseNote: 'Genellikle 1 iş günü içinde dönüş yaparız.',
  },
  en: {
    heading: 'Plan options',
    billingLabel: 'Billing period',
    monthly: 'Monthly',
    yearly: 'Yearly',
    perMonth: '/mo',
    vatIncluded: ' · VAT included',
    free: 'Free',
    recommended: 'RECOMMENDED',
    trial: 'Start 14-day free trial',
    subscribe: 'Pay by card',
    continuePlan: (price: string) => `Continue with this plan · ${price}`,
    yearlyContact: 'Contact us for yearly billing',
    contactFallback: 'Contact us',
    toPanel: 'Back to your panel',
    teamNote: 'Only the account owner can pay.',
    tooSmall: (owned: number, max: number) =>
      `You have ${owned} businesses; this plan covers ${max === 1 ? '1 business' : `up to ${max}`}`,
    businessCount: 'Businesses',
    fewer: 'Remove one business',
    more: 'Add one business',
    countUnit: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    included: (n: number) => (n === 1 ? '1 business included.' : `${n} businesses included.`),
    extraLine: (price: string, max: number) => `Extra business: ${price}/mo (up to +${max})`,
    ownedNote: (n: number) => (n === 1 ? 'Set for your 1 business.' : `Set for your ${n} businesses.`),
    keptNote: (n: number) =>
      n === 1 ? 'You currently pay for 1 extra business.' : `You currently pay for ${n} extra businesses.`,
    addonsKept: (names: string) => `The add-on modules you pay for now are selected: ${names}.`,
    addonsTitle: 'Add a module',
    addonsHint: 'Pick a module this plan does not include; you pay for it with the plan and it turns on for all your businesses.',
    addonsHintTrial:
      'These modules are also on during the 14-day trial. After it, pick the ones this plan does not include and pay for them with the plan.',
    addonsHintTrialOwner:
      'These modules are on in your trial. If you pay during the trial, every module stays on until the trial ends; your plan and the add-ons you pick start when it ends.',
    addonChip: (name: string, price: string) => `${name} · ${price}/mo`,
    addonsIncluded: (price: string, yearly: boolean) =>
      `Your add-on modules are in the price: +${price}${yearly ? '/yr' : '/mo'}`,
    flowTitle: 'How it works',
    flowSteps: [
      { title: 'Every module on for 14 days', body: 'Try it without a card: the menu, Pulse AI, the loyalty card, surveys and other platforms included.' },
      { title: 'Then the General plan', body: 'When the trial ends your account continues on the free General plan: your businesses stay open and reviews go to Google. Your data is not deleted.' },
      { title: 'Add modules one by one', body: 'Pay only for the modules you use; a module you add turns on for all your businesses.' },
    ],
    freeCta: 'Start for free',
    freeBaseIncluded: (price: string, max: number) => `1 business free. Extra business: ${price}/mo (up to +${max}).`,
    freeBasePick: 'Pick a module or a business',
    freeBasePickNote: 'The General plan is free; you pay only for the modules and extra businesses you pick.',
    addonsTitleFree: 'Add a module',
    addonsHintFree: 'Pick the modules you want; each is paid monthly and turns on for all your businesses.',
    preInfo: {
      before: 'By continuing to payment you accept the ',
      contract: 'Distance Services Agreement',
      middle: ' and the ',
      refund: 'Refund and Cancellation Policy',
      after: '.',
    },
    flatBadge: (n: number) => `${n}% off`,
    upToBadge: (n: number) => `Up to ${n}% off`,
    twoMonthsFree: '2 months free',
    listPrice: 'List price',
    yearlyTotal: (v: string) => `${v} billed per year`,
    yearlySaving: (n: number) => `${n}% less than paying monthly`,
    enterprise: (n: number) => `More than ${n} businesses or a franchise? Book a meeting and we will price it by your branches.`,
    perBusiness: '/ business / mo',
    perBusinessShort: 'per business',
    totalLabel: 'Total',
    totalMonthly: (count: string, v: string) => `${count} · ${v}/mo`,
    totalYearly: (count: string, v: string) => `${count} · ${v}/yr`,
    perBusinessNote: (unit: string, max: number) =>
      `Each business adds ${unit}/mo. More than ${max} businesses: Franchise.`,
    franchiseBadge: 'ENTERPRISE',
    franchisePrice: 'Custom price',
    franchiseSub: 'Agreed in a meeting, based on your branches and needs.',
    franchiseCta: 'Book a meeting',
    franchiseNote: 'We usually reply within one business day.',
  },
} as const;

function listMonthly(p: PublicPlan): number {
  return p.tryPrices ? p.tryPrices.listMonthly : p.priceMonthly;
}

function yearlyTotalOf(p: PublicPlan): number {
  return p.tryPrices ? p.tryPrices.yearlyTotal : p.priceYearlyTotal;
}

function yearlyMonthlyOf(p: PublicPlan): number {
  return p.tryPrices ? p.tryPrices.yearlyMonthly : p.priceYearly;
}

/**
 * Yearly saving in percent versus paying the effective monthly price for 12
 * months, computed from the plan data (the admin may set a custom yearly
 * price, so a hard-coded "20%" could be wrong). 0 = no saving.
 */
function yearlySavingPct(p: PublicPlan): number {
  const monthly = effectiveMonthlyPrice(p);
  const total = yearlyTotalOf(p);
  if (monthly <= 0 || total <= 0) return 0;
  const pct = Math.round((1 - total / (monthly * 12)) * 100);
  return pct > 0 && pct < 100 ? pct : 0;
}

/** True when a year costs exactly 10 months (the catalog default): "2 ay ücretsiz". */
function isTenForTwelve(p: PublicPlan): boolean {
  const monthly = effectiveMonthlyPrice(p);
  return monthly > 0 && Math.round(yearlyTotalOf(p)) === Math.round(monthly * 10);
}

/** True when the admin-configured button points at sign-up (the free trial). */
function isTrialHref(href: string): boolean {
  return !href || /(^|\/)auth\/register(?:[/?#]|$)/.test(href);
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString('en-US')}`;
}

/**
 * Monthly price of one extra business in the page's currency (TL on the
 * Turkish page, USD on the English one), or null when the plan has no
 * add-on in that currency (CLAUDE.md §15.2).
 */
function extraUnitMonthly(p: PublicPlan): number | null {
  const offer = p.extraBusiness;
  if (!offer || p.maxBusinesses == null) return null;
  const value = p.tryPrices ? offer.tryMonthly : offer.usdMonthly;
  return value != null && value > 0 ? value : null;
}

/**
 * Lira amount PayNKolay charges for the plan plus `extras` extra businesses
 * for one period (the same formula as paynkolayCheckoutAmounts). Null when
 * there is no card checkout, or when extras are asked for but have no lira
 * price (the checkout route refuses those, it never undercharges).
 */
function checkoutAmount(p: PublicPlan, billing: Billing, extras: number, addonMonthlyTry = 0): number | null {
  if (p.paymentProvider !== 'paynkolay' || !p.checkout) return null;
  const amount = billing === 'yearly' ? p.checkout.yearlyTry : p.checkout.monthlyTry;
  // Genel (free base) has 0 of its own; any other plan needs a price.
  if (amount == null || amount < 0 || (amount === 0 && !p.freeBase)) return null;
  const addons = addonMonthlyTry > 0 ? (billing === 'yearly' ? addonYearlyPrice(addonMonthlyTry) : addonMonthlyTry) : 0;
  let total = amount + addons;
  if (extras > 0) {
    const unit = p.extraBusiness?.tryMonthly;
    if (unit == null || extras > (p.extraBusiness?.max ?? 0)) return null;
    total += extras * (billing === 'yearly' ? extraBusinessYearlyPrice(unit) : unit);
  }
  // Nothing picked on Genel = nothing to pay.
  return total > 0 ? total : null;
}

/**
 * Where a card's "İşletme sayısı" stepper starts (tests/review-fixes-ui.test.ts).
 * `floor` is what the owner's businesses need (null need = the plan cannot
 * cover them → 0); on the plan the owner pays for by card the stepper starts
 * at no fewer than the extras already paid for (`kept`, same rule as
 * pickerExtras in the billing card), so "continue" never drops a paid extra by
 * itself while lowering it stays possible. Without an add-on all values are 0.
 */
export function stepperExtras(opts: {
  canAddBusinesses: boolean;
  extraMax: number;
  needed: number | null;
  ownPlan: boolean;
  paidExtras: number;
}): { floor: number; kept: number; start: number } {
  if (!opts.canAddBusinesses) return { floor: 0, kept: 0, start: 0 };
  const floor = Math.min(opts.extraMax, Math.max(0, opts.needed ?? 0));
  const kept = opts.ownPlan ? Math.min(opts.extraMax, Math.max(0, opts.paidExtras)) : 0;
  return { floor, kept, start: Math.max(floor, kept) };
}

/**
 * Add-on module chips of one plan card (CLAUDE.md §5.2, §15.2;
 * tests/pricing-addon-chips.test.ts). `offers` = modules the plan does not
 * include and sells (addonOffersForPlan). `chosen` = the visitor's picks on
 * this card (undefined until they touch a chip); until then the add-ons the
 * owner already pays for start selected, so continuing never drops one by
 * itself. `usd` = the card shows US dollars (English page): a module without
 * a dollar price is only listed when the owner already has it (its lira price
 * still goes into the card payment), and adds nothing to the dollar total.
 */
export function cardAddons(opts: {
  offers: readonly ModuleAddonOffer[];
  chosen: readonly string[] | undefined;
  owned: readonly string[];
  usd: boolean;
}): {
  shown: ModuleAddonOffer[];
  selected: PlanModuleKey[];
  /** Selected modules the owner already pays for. */
  kept: PlanModuleKey[];
  /** Monthly lira total of the selection (what the card payment adds). */
  monthlyTry: number;
  /** Monthly total in the card's currency (the shown price). */
  monthlyShown: number;
} {
  const owned = new Set(opts.owned);
  const shown = opts.offers.filter((o) => !opts.usd || (o.monthlyUsd ?? 0) > 0 || owned.has(o.key));
  const selected = clampAddonModules(shown, opts.chosen ?? opts.owned);
  const picked = new Set<string>(selected);
  const monthlyTry = addonModulesMonthlyTry(shown, selected);
  const monthlyShown = opts.usd
    ? shown.reduce((sum, o) => (picked.has(o.key) ? sum + (o.monthlyUsd ?? 0) : sum), 0)
    : monthlyTry;
  return { shown, selected, kept: selected.filter((k) => owned.has(k)), monthlyTry, monthlyShown };
}

/** Adds or removes `key` from a chip selection (catalogue order, no duplicates). */
export function toggleAddon(selected: readonly string[], key: string): PlanModuleKey[] {
  const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
  return parseAddonModulesParam(next);
}

/**
 * Pricing cards — plans, prices, descriptions and bullets come from the
 * SubscriptionPlan table (admin /admin/plans). The Turkish page shows TRY
 * (what PayNKolay charges, VAT included), the English page USD for
 * reference (CLAUDE.md §15.2). The buttons depend on who is looking
 * (useMarketingAuth → /api/auth/me):
 *   • visitor → primary: free trial (sign-up, no card); secondary: card
 *     checkout via PayNKolay (TRY) for the selected period, or — when the
 *     period has no card checkout — a contact link.
 *   • signed-in owner → primary: card checkout ("Bu paketle devam et"), never
 *     the sign-up (register → dashboard → pricing would loop). A plan that
 *     covers fewer businesses than the owner has is shown disabled, the same
 *     rule the checkout route enforces (?payment=plan_too_small).
 *   • team member / admin → back to the panel; only the owner can pay.
 * A plan with an extra-business add-on (CLAUDE.md §15.2) gets an "İşletme
 * sayısı" stepper: it changes the shown price and adds `&extra=<n>` to the
 * checkout link. A signed-in owner starts at the extras their business count
 * needs, and on the plan they pay for by card at no fewer than the extras they
 * already pay for (same rule as pickerExtras in the billing card): continuing
 * never drops a paid extra by itself. Each card-paid plan also lists the
 * modules it does not include but sells as add-ons (CLAUDE.md §5.2, §15.2) as
 * toggle chips with their monthly price; picks add to the shown price and go
 * into the checkout link (paynkolayCheckoutHref `modules`), also on a first
 * purchase after the trial. The add-ons a card-paid owner already pays for
 * start selected (cardAddons). Under the cards, a strip explains the
 * free plan the account falls back to after the trial (its businesses stay
 * open, Google only).
 */
function formatTry(value: number, locale: 'tr' | 'en'): string {
  return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export default function PricingPlans({ locale, plans, addonRows = [] }: Props) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  const [billing, setBilling] = useState<Billing>('monthly');
  // Extra businesses picked on each card; unset = what the owner needs (0 for visitors).
  const [chosenExtras, setChosenExtras] = useState<Record<string, number>>({});
  // Add-on module chips picked on each card; unset = the add-ons the owner already pays for.
  const [chosenAddons, setChosenAddons] = useState<Record<string, PlanModuleKey[]>>({});
  const auth = useMarketingAuth();

  // Who is looking. Until the probe answers, the visitor buttons are shown.
  const signedInUser = !auth.pending && auth.source === 'user';
  // account null = lookup failed: offer checkout, the route still checks the role.
  const ownerMode = signedInUser && (auth.account == null || auth.account.role === 'restaurant_owner');
  const panelMode = !auth.pending && auth.isLoggedIn && !ownerMode;
  const ownedBusinesses = ownerMode ? (auth.account?.businessCount ?? 0) : 0;
  // The plan the owner pays for by card now, with its paid extras (null otherwise).
  const currentPlanId = ownerMode ? (auth.account?.currentPlanId ?? null) : null;
  const currentExtras = ownerMode ? (auth.account?.extraBusinesses ?? 0) : 0;
  // Add-on modules the owner pays for now (only a card-paid owner has any).
  const [ownedAddons, setOwnedAddons] = useState<string[]>([]);
  useEffect(() => {
    if (!currentPlanId) return;
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch('/api/billing/summary', { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { addons?: { active?: unknown } };
        setOwnedAddons(parseAddonModulesParam(data.addons?.active ?? []));
      } catch {
        // Without the summary the buttons carry no add-ons; the panel still lists them.
      }
    })();
    return () => controller.abort();
  }, [currentPlanId]);

  const savingPlans = plans.filter((p) => yearlySavingPct(p) > 0);
  const savings = savingPlans.map(yearlySavingPct);
  const maxSaving = savings.length > 0 ? Math.max(...savings) : 0;
  const uniformSaving = savings.length > 0 && savings.every((n) => n === savings[0]);
  const allTenForTwelve = savingPlans.length > 0 && savingPlans.every(isTenForTwelve);
  // Genel has no own price, but its modules and extra businesses cost 10 months a year.
  const freeBaseTenForTwelve = maxSaving === 0 && plans.some((p) => p.freeBase);
  const toggleBadge = freeBaseTenForTwelve
    ? copy.twoMonthsFree
    : maxSaving > 0
      ? allTenForTwelve
        ? copy.twoMonthsFree
        : uniformSaving
          ? copy.flatBadge(maxSaving)
          : copy.upToBadge(maxSaving)
      : null;

  // The most businesses any plan covers with its extras (the "write to us" line).
  const maxCoverage = plans.reduce(
    (max, p) =>
      Math.max(max, (p.maxBusinesses ?? 0) + (extraUnitMonthly(p) != null ? (p.extraBusiness?.max ?? 0) : 0)),
    0,
  );
  const visitorMode = !ownerMode && !panelMode;
  // Visitors and owners still in the trial read that the modules are on now and paid after it.
  const trialView = visitorMode || (ownerMode && auth.account?.plan === 'trial');

  const gridCols =
    plans.length >= 4
      ? 'sm:grid-cols-2 xl:grid-cols-4'
      : plans.length === 3
        ? 'md:grid-cols-2 lg:grid-cols-3'
        : plans.length === 2
          ? 'mx-auto max-w-[880px] md:grid-cols-2'
          : 'mx-auto max-w-[460px]';

  const segment = (active: boolean) =>
    `inline-flex min-h-[44px] items-center gap-2 rounded-full px-7 text-[16px] transition-colors ${
      active ? 'bg-[var(--rt-brand-500)] text-white shadow-[var(--rt-sh-btn-inset)]' : 'text-[var(--rt-ink-700)]'
    }`;

  return (
    <div>
      <h2 className="sr-only">{copy.heading}</h2>

      <div className="mb-10 flex justify-center">
        <div
          role="group"
          aria-label={copy.billingLabel}
          className="inline-flex items-center gap-4 rounded-full bg-[var(--rt-cream)] p-2"
        >
          <button
            type="button"
            aria-pressed={billing === 'monthly'}
            onClick={() => setBilling('monthly')}
            className={segment(billing === 'monthly')}
          >
            {copy.monthly}
          </button>
          <button
            type="button"
            aria-pressed={billing === 'yearly'}
            onClick={() => setBilling('yearly')}
            className={segment(billing === 'yearly')}
          >
            {copy.yearly}
            {toggleBadge ? (
              <span
                className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${
                  billing === 'yearly' ? 'bg-[#C6F24E] text-[#0A0A0A]' : 'bg-[#EAF9B8] text-[#0A0A0A]'
                }`}
              >
                {toggleBadge}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-5 lg:gap-6 ${gridCols}`}>
        {plans.map((p) => {
          // Extra businesses (CLAUDE.md §15.2): a signed-in owner starts at
          // what their business count needs; a plan that cannot cover them
          // even with every extra is disabled (the checkout route refuses it).
          // Their own card plan starts at the extras already paid for, so
          // "continue" keeps them (pickerExtras); the floor stays what the
          // businesses need, so lowering them is a deliberate choice.
          const unit = extraUnitMonthly(p);
          const canAddBusinesses = unit != null && p.maxBusinesses != null;
          const extraMax = canAddBusinesses ? (p.extraBusiness?.max ?? 0) : 0;
          const neededRaw = ownerMode ? extrasNeeded(p, ownedBusinesses) : 0;
          const needed = canAddBusinesses ? neededRaw : neededRaw === 0 ? 0 : null;
          const minExtras = needed ?? 0;
          const { kept: keptExtras, start: defaultExtras } = stepperExtras({
            canAddBusinesses,
            extraMax,
            needed,
            ownPlan: currentPlanId === p.id,
            paidExtras: currentExtras,
          });
          const extras = canAddBusinesses
            ? Math.min(extraMax, Math.max(minExtras, chosenExtras[p.id] ?? defaultExtras))
            : 0;
          const setExtras = (n: number) =>
            setChosenExtras((prev) => ({ ...prev, [p.id]: Math.min(extraMax, Math.max(minExtras, n)) }));
          const extraMonthly = extras * (unit ?? 0);
          const extraYearly = unit != null ? extras * extraBusinessYearlyPrice(unit) : 0;

          // Add-on modules (CLAUDE.md §5.2, §15.2): chips for the modules this
          // plan does not include but sells; picks change the shown price and
          // go into the card payment link. A plan without card payment sells none.
          const sellsByCard = p.paymentProvider === 'paynkolay' && !!p.checkout && ((p.checkout.monthlyTry ?? 0) > 0 || p.freeBase === true);
          const addons = cardAddons({
            offers: sellsByCard ? planAddonOffers(p, addonRows) : [],
            chosen: chosenAddons[p.id],
            owned: ownedAddons,
            usd: !p.tryPrices,
          });
          const toggleChip = (key: string) =>
            setChosenAddons((prev) => ({ ...prev, [p.id]: toggleAddon(addons.selected, key) }));
          const addonShownMonthly = addons.monthlyShown;
          const addonShownYearly = addonYearlyPrice(addonShownMonthly);

          const monthly = effectiveMonthlyPrice(p) + extraMonthly + addonShownMonthly;
          const hasMonthlyDiscount = effectiveMonthlyPrice(p) < listMonthly(p);
          const saving = yearlySavingPct(p);
          const yearlyTotal = yearlyTotalOf(p) + extraYearly + addonShownYearly;
          const price =
            billing === 'monthly'
              ? monthly
              : extras > 0 || addonShownMonthly > 0
                ? Math.round(yearlyTotal / 12)
                : yearlyMonthlyOf(p);
          // Turkish page: TRY, the currency PayNKolay charges. English: USD.
          const fmt = (v: number) => (p.tryPrices ? formatTry(v, locale) : formatUsd(v));
          // Premium cards (2026-12): the featured plan is a graphite card with
          // lime accents; Franchise (contact sales) shows no price and books a meeting.
          const featured = p.isFeatured && !p.contactSales;
          const dark = featured;
          const contact = p.contactSales === true;
          // Per-business pricing: one business in the plan price and every
          // further business at the same price (CLAUDE.md §15.2).
          const perBusiness =
            canAddBusinesses && p.maxBusinesses === 1 && unit != null && unit === effectiveMonthlyPrice(p);
          const businessTotal = (p.maxBusinesses ?? 0) + extras;
          const unitPrice = billing === 'monthly' ? effectiveMonthlyPrice(p) : yearlyMonthlyOf(p);

          const trialPrimary = isTrialHref(p.buttonHref);
          const primaryHref = trialPrimary
            ? `${base}/auth/register`
            : p.buttonHref.startsWith('http')
              ? p.buttonHref
              : `${base}${p.buttonHref.startsWith('/') ? '' : '/'}${p.buttonHref}`;
          const primaryLabel = trialPrimary ? copy.trial : p.buttonText || copy.contactFallback;
          // Card payment (PayNKolay, TRY) for the selected period, extras and add-ons, when set up.
          const checkoutTry = checkoutAmount(p, billing, extras, addons.monthlyTry);
          const checkoutReady = checkoutTry != null && checkoutTry > 0;
          // Signed out, the checkout route sends the visitor to sign-up with
          // this whole link (modules included) as `?next=`.
          const checkoutHref = paynkolayCheckoutHref({
            planId: p.id,
            cycle: billing,
            locale,
            extra: extras,
            modules: addons.selected,
          });
          // Same rule as the checkout route (?payment=plan_too_small).
          const tooSmall = ownerMode && needed == null;
          const tooSmallId = `plan-${p.id}-too-small`;
          const primaryClass = `rt-btn rt-btn--block ${featured ? 'rt-btn--primary' : 'rt-btn--solid'}`;
          const contactLabel = billing === 'yearly' && price > 0 ? copy.yearlyContact : copy.contactFallback;

          const muted = dark ? 'text-white/70' : 'text-[#525252]';
          const textLink = `flex min-h-[44px] w-full items-center justify-center rounded-full text-[14px] font-medium underline decoration-2 underline-offset-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] ${
            dark
              ? 'text-white decoration-[#C6F24E] hover:text-[#C6F24E]'
              : 'text-[#0A0A0A] decoration-[#C6F24E] hover:decoration-[#0A0A0A]'
          }`;
          // Pre-contract information (Mesafeli Sözleşmeler Yönetmeliği) next to any pay button.
          const preInfo = (
            <p className={`text-center text-[12px] leading-[1.5] ${muted}`}>
              {copy.preInfo.before}
              <Link
                href={`${base}/mesafeli-hizmet-sozlesmesi`}
                className={`underline decoration-[#C6F24E] decoration-2 underline-offset-2 ${dark ? 'hover:text-white' : 'hover:text-[#0A0A0A]'}`}
              >
                {copy.preInfo.contract}
              </Link>
              {copy.preInfo.middle}
              <Link
                href={`${base}/iade-iptal-politikasi`}
                className={`underline decoration-[#C6F24E] decoration-2 underline-offset-2 ${dark ? 'hover:text-white' : 'hover:text-[#0A0A0A]'}`}
              >
                {copy.preInfo.refund}
              </Link>
              {copy.preInfo.after}
            </p>
          );

          return (
            <article
              key={p.id}
              aria-labelledby={`plan-${p.id}`}
              className={`group relative flex flex-col overflow-hidden rounded-[28px] p-7 transition-[transform,box-shadow] duration-300 motion-safe:hover:-translate-y-1 sm:p-9 ${
                featured
                  ? 'mt-3 bg-[#0A0A0A] text-white shadow-[0_40px_90px_-40px_rgba(10,10,10,0.75)] ring-1 ring-[#C6F24E]/50 md:mt-0'
                  : contact
                    ? 'border border-[#0A0A0A]/15 bg-[linear-gradient(160deg,#FFFFFF_0%,#F6F6F2_100%)] text-[#0A0A0A] shadow-[0_24px_60px_-36px_rgba(10,10,10,0.35)]'
                    : 'border border-[#EDEDED] bg-white text-[#0A0A0A] shadow-[0_24px_60px_-40px_rgba(10,10,10,0.25)]'
              }`}
            >
              {featured ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#C6F24E]/20 blur-3xl"
                />
              ) : null}

              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {featured ? (
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#C6F24E] px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-[#0A0A0A]">
                      <Sparkles size={12} strokeWidth={2.5} aria-hidden="true" />
                      {copy.recommended}
                    </span>
                  ) : contact ? (
                    <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-white">
                      <Building2 size={12} strokeWidth={2.5} className="text-[#C6F24E]" aria-hidden="true" />
                      {copy.franchiseBadge}
                    </span>
                  ) : null}
                  <h3
                    id={`plan-${p.id}`}
                    className={`text-[26px] font-medium leading-[1.15] tracking-[-0.02em] ${dark ? 'text-white' : 'text-[#0A0A0A]'}`}
                  >
                    {p.name}
                  </h3>
                </div>
                {billing === 'monthly' && hasMonthlyDiscount && p.discount.label ? (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                      dark ? 'bg-[#C6F24E] text-[#0A0A0A]' : 'bg-[#EAF9B8] text-[#0A0A0A]'
                    }`}
                  >
                    {p.discount.label}
                  </span>
                ) : null}
              </div>
              {/* Two-line slot from md up so prices line up across cards. */}
              {p.description ? (
                <p className={`relative mt-2 text-[15px] leading-[1.55] md:min-h-[3.1em] ${muted}`}>{p.description}</p>
              ) : null}

              {contact ? (
                <div className="relative mt-6 border-b border-[#0A0A0A]/10 pb-6">
                  <p className="text-[34px] font-medium leading-[1.1] tracking-[-0.02em] text-[#0A0A0A]">
                    {copy.franchisePrice}
                  </p>
                  <p className={`mt-2 text-[14px] leading-[1.5] ${muted}`}>{copy.franchiseSub}</p>
                </div>
              ) : (
              <div className={`relative mt-6 border-b pb-6 ${dark ? 'border-white/10' : 'border-[#EDEDED]'}`}>
                <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                  <span
                    className={`text-[52px] font-medium leading-none tracking-[-0.03em] tabular-nums ${
                      dark ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'
                    }`}
                  >
                    {perBusiness ? fmt(unitPrice) : price === 0 ? copy.free : fmt(price)}
                  </span>
                  {price > 0 || perBusiness ? (
                    <span className={`text-[15px] ${muted}`}>
                      {perBusiness ? copy.perBusiness : copy.perMonth}
                      {p.tryPrices ? copy.vatIncluded : ''}
                    </span>
                  ) : null}
                </p>
                {billing === 'monthly' && hasMonthlyDiscount ? (
                  <p className={`mt-2 text-[13px] ${muted}`}>
                    {copy.listPrice}:{' '}
                    <span className="line-through">
                      {fmt(perBusiness ? listMonthly(p) : listMonthly(p) + extraMonthly + addonShownMonthly)}
                      {perBusiness ? copy.perBusiness : copy.perMonth}
                    </span>
                  </p>
                ) : null}
                {!canAddBusinesses && addonShownMonthly > 0 ? (
                  <p className={`mt-2 text-[13px] leading-[1.5] ${muted}`}>
                    {copy.addonsIncluded(
                      fmt(billing === 'yearly' ? addonShownYearly : addonShownMonthly),
                      billing === 'yearly',
                    )}
                  </p>
                ) : null}
                {billing === 'yearly' && (saving > 0 || (!canAddBusinesses && yearlyTotal > 0)) ? (
                  <p className={`mt-2 text-[13px] leading-[1.5] ${muted}`}>
                    {!canAddBusinesses && yearlyTotal > 0 ? copy.yearlyTotal(fmt(yearlyTotal)) : ''}
                    {!canAddBusinesses && yearlyTotal > 0 && saving > 0 ? ' · ' : ''}
                    {saving > 0 ? (isTenForTwelve(p) ? copy.twoMonthsFree : copy.yearlySaving(saving)) : ''}
                  </p>
                ) : null}
              </div>
              )}

              {canAddBusinesses && p.maxBusinesses != null && unit != null ? (
                <div
                  className={`relative mt-6 rounded-2xl p-4 ${dark ? 'bg-white/[0.06] ring-1 ring-white/10' : 'bg-[#FAFAFA] ring-1 ring-[#EDEDED]'}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      id={`plan-${p.id}-count`}
                      className={`text-[15px] font-semibold ${dark ? 'text-white' : 'text-[#0A0A0A]'}`}
                    >
                      {copy.businessCount}
                    </span>
                    <div
                      role="group"
                      aria-labelledby={`plan-${p.id} plan-${p.id}-count`}
                      className={`inline-flex items-center rounded-full ${dark ? 'bg-white/10' : 'border border-[#EDEDED] bg-white'}`}
                    >
                      <button
                        type="button"
                        onClick={() => setExtras(extras - 1)}
                        disabled={extras <= minExtras || tooSmall}
                        aria-label={copy.fewer}
                        className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] disabled:cursor-not-allowed disabled:hover:bg-transparent ${dark ? 'text-white hover:bg-white/10 disabled:text-white/30' : 'text-[#0A0A0A] hover:bg-[#F2F2F2] disabled:text-[#A3A3A3]'}`}
                      >
                        <Minus size={16} strokeWidth={2.25} aria-hidden="true" />
                      </button>
                      <output
                        aria-live="polite"
                        className={`min-w-[2.5ch] text-center text-[16px] font-semibold tabular-nums ${dark ? 'text-white' : 'text-[#0A0A0A]'}`}
                      >
                        <span aria-hidden="true">{p.maxBusinesses + extras}</span>
                        <span className="sr-only">{copy.countUnit(p.maxBusinesses + extras)}</span>
                      </output>
                      <button
                        type="button"
                        onClick={() => setExtras(extras + 1)}
                        disabled={extras >= extraMax || tooSmall}
                        aria-label={copy.more}
                        className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] disabled:cursor-not-allowed disabled:hover:bg-transparent ${dark ? 'text-white hover:bg-white/10 disabled:text-white/30' : 'text-[#0A0A0A] hover:bg-[#F2F2F2] disabled:text-[#A3A3A3]'}`}
                      >
                        <Plus size={16} strokeWidth={2.25} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div
                    className={`mt-4 flex items-baseline justify-between gap-3 border-t pt-3 ${dark ? 'border-white/10' : 'border-[#EDEDED]'}`}
                  >
                    <span className={`text-[13px] ${muted}`}>{copy.totalLabel}</span>
                    <span
                      aria-live="polite"
                      className={`text-right text-[15px] font-semibold tabular-nums ${dark ? 'text-white' : 'text-[#0A0A0A]'}`}
                    >
                      {(billing === 'monthly' ? monthly : yearlyTotal) <= 0
                        ? `${copy.countUnit(businessTotal)} · ${copy.free}`
                        : billing === 'monthly'
                          ? copy.totalMonthly(copy.countUnit(businessTotal), fmt(monthly))
                          : copy.totalYearly(copy.countUnit(businessTotal), fmt(yearlyTotal))}
                    </span>
                  </div>
                  {addonShownMonthly > 0 ? (
                    <p className={`mt-2 text-[12px] leading-[1.5] ${muted}`}>
                      {copy.addonsIncluded(
                        fmt(billing === 'yearly' ? addonShownYearly : addonShownMonthly),
                        billing === 'yearly',
                      )}
                    </p>
                  ) : null}
                  <p className={`mt-2 text-[12px] leading-[1.5] ${muted}`}>
                    {perBusiness
                      ? copy.perBusinessNote(fmt(unit), (p.maxBusinesses ?? 0) + extraMax)
                      : p.freeBase && p.maxBusinesses === 1
                        ? copy.freeBaseIncluded(fmt(unit), extraMax)
                        : `${copy.included(p.maxBusinesses)} ${copy.extraLine(fmt(unit), extraMax)}`}
                    {keptExtras > minExtras
                      ? ` ${copy.keptNote(keptExtras)}`
                      : ownerMode && (needed ?? 0) > 0
                        ? ` ${copy.ownedNote(ownedBusinesses)}`
                        : ''}
                  </p>
                </div>
              ) : p.maxBusinesses != null && !contact ? (
                <p className={`relative mt-6 text-[15px] font-semibold ${dark ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'}`}>
                  {businessCountLabel(p.maxBusinesses, locale)}
                </p>
              ) : null}
              {p.features.length > 0 ? (
                <ul className={`relative ${p.maxBusinesses != null && !contact ? 'mt-5' : 'mt-6'} flex-1 space-y-3`}>
                  {p.features.map((feat, i) => (
                    <li key={`${p.id}-${i}`} className="flex items-start gap-3 text-[15px] leading-[1.5]">
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                          dark ? 'bg-[#C6F24E]' : 'bg-[#EAF9B8]'
                        }`}
                      >
                        <Check size={12} className="text-[var(--rt-brand-700)]" strokeWidth={2.5} />
                      </span>
                      <span className={dark ? 'text-white' : 'text-[#0A0A0A]'}>{feat}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex-1" />
              )}

              {addons.shown.length > 0 ? (
                <div className={`relative mt-6 border-t pt-5 ${dark ? 'border-white/10' : 'border-[#EDEDED]'}`}>
                  <p
                    id={`plan-${p.id}-addons`}
                    className={`text-[15px] font-semibold ${dark ? 'text-white' : 'text-[#0A0A0A]'}`}
                  >
                    {p.freeBase ? copy.addonsTitleFree : copy.addonsTitle}
                  </p>
                  <p className={`mt-1 text-[13px] leading-[1.5] ${muted}`}>
                    {ownerMode && auth.account?.plan === 'trial'
                      ? copy.addonsHintTrialOwner
                      : p.freeBase
                        ? copy.addonsHintFree
                        : trialView
                          ? copy.addonsHintTrial
                          : copy.addonsHint}
                  </p>
                  <div
                    role="group"
                    aria-labelledby={`plan-${p.id}-addons`}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {addons.shown.map((o) => {
                      const on = addons.selected.includes(o.key);
                      const name = locale === 'tr' ? o.nameTr : o.nameEn;
                      return (
                        <button
                          key={o.key}
                          type="button"
                          aria-pressed={on}
                          title={moduleBody(o.key, locale) || undefined}
                          disabled={tooSmall}
                          onClick={() => toggleChip(o.key)}
                          className={`inline-flex min-h-[40px] max-w-full items-center gap-1.5 rounded-full border px-3.5 text-left text-[13px] leading-[1.3] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6F24E] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 ${
                            on
                              ? 'border-[#A8D62E] bg-[#EAF9B8] font-medium text-[#0A0A0A]'
                              : dark
                                ? 'border-white/15 bg-white/5 text-white hover:border-white/40'
                                : 'border-[#EDEDED] bg-white text-[#0A0A0A] hover:border-[#0A0A0A]'
                          }`}
                        >
                          {on ? (
                            <Check size={14} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
                          ) : (
                            <Plus size={14} strokeWidth={2.25} className="shrink-0" aria-hidden="true" />
                          )}
                          <span>{copy.addonChip(name, formatAddonPrice(o, locale))}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="relative mt-8 space-y-3">
                {contact ? (
                  <>
                    <Link
                      href={`${base}${FRANCHISE_CONTACT_PATH}`}
                      className="rt-btn rt-btn--block rt-btn--solid group/cta inline-flex items-center justify-center gap-2"
                    >
                      {copy.franchiseCta}
                      <ArrowRight
                        size={16}
                        strokeWidth={2.25}
                        aria-hidden="true"
                        className="transition-transform motion-safe:group-hover/cta:translate-x-0.5"
                      />
                    </Link>
                    <p className={`text-center text-[13px] leading-[1.5] ${muted}`}>{copy.franchiseNote}</p>
                  </>
                ) : ownerMode ? (
                  checkoutReady && tooSmall ? (
                    <>
                      <button
                        type="button"
                        disabled
                        aria-describedby={tooSmallId}
                        className={`${primaryClass} cursor-not-allowed opacity-50`}
                      >
                        {copy.continuePlan(formatTry(checkoutTry as number, locale))}
                      </button>
                      <p id={tooSmallId} className={`text-center text-[13px] leading-[1.5] ${muted}`}>
                        {copy.tooSmall(ownedBusinesses, (p.maxBusinesses ?? 0) + extraMax)}
                      </p>
                    </>
                  ) : checkoutReady ? (
                    <>
                      <a href={checkoutHref} rel="nofollow" className={primaryClass}>
                        {copy.continuePlan(formatTry(checkoutTry as number, locale))}
                      </a>
                      {addons.kept.length > 0 ? (
                        <p className={`text-center text-[13px] leading-[1.5] ${muted}`}>
                          {copy.addonsKept(addons.kept.map((k) => moduleName(k, locale)).join(', '))}
                        </p>
                      ) : null}
                      {preInfo}
                    </>
                  ) : p.freeBase && !tooSmall ? (
                    <>
                      <button type="button" disabled className={`${primaryClass} cursor-not-allowed opacity-60`}>
                        {copy.freeBasePick}
                      </button>
                      <p className={`text-center text-[13px] leading-[1.5] ${muted}`}>{copy.freeBasePickNote}</p>
                    </>
                  ) : (
                    <Link
                      href={trialPrimary ? `${base}/contact` : primaryHref}
                      className={primaryClass}
                    >
                      {trialPrimary ? contactLabel : primaryLabel}
                    </Link>
                  )
                ) : panelMode ? (
                  <>
                    <a
                      href={auth.source === 'admin' ? '/admin/dashboard' : `${base}/dashboard`}
                      className={primaryClass}
                    >
                      {copy.toPanel}
                    </a>
                    {auth.source === 'user' ? (
                      <p className={`text-center text-[13px] leading-[1.5] ${muted}`}>{copy.teamNote}</p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Link href={primaryHref} rel={trialPrimary ? 'nofollow' : undefined} className={primaryClass}>
                      {primaryLabel}
                    </Link>
                    {checkoutReady ? (
                      <>
                        <a href={checkoutHref} rel="nofollow" className={textLink}>
                          {copy.subscribe} · {formatTry(checkoutTry as number, locale)}
                        </a>
                        {preInfo}
                      </>
                    ) : null}
                    {billing === 'yearly' && price > 0 && !checkoutReady ? (
                      <Link href={`${base}/contact`} className={textLink}>
                        {copy.yearlyContact}
                      </Link>
                    ) : null}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* How the modular pricing works (CLAUDE.md §15.2): trial with every module, then Genel, then modules one by one. */}
      <section
        aria-labelledby="plan-flow-title"
        className="mt-6 rounded-[var(--rt-r-lg)] border border-[var(--rt-line)] bg-[var(--rt-cream)] p-6 sm:p-8"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 id="plan-flow-title" className="text-[18px] font-semibold leading-[1.3] text-[#0A0A0A]">
            {copy.flowTitle}
          </h3>
          {visitorMode ? (
            <Link
              href={`${base}/auth/register`}
              rel="nofollow"
              className="rt-btn rt-btn--outline rt-btn--sm w-full shrink-0 sm:w-auto"
            >
              {copy.freeCta}
            </Link>
          ) : null}
        </div>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {copy.flowSteps.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0A0A0A] text-[13px] font-semibold text-[#C6F24E]"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold leading-[1.4] text-[#0A0A0A]">{step.title}</span>
                <span className="mt-1 block text-[14px] leading-[1.55] text-[#525252]">{step.body}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {maxCoverage > 0 && !plans.some((p) => p.contactSales) ? (
        <p className="mt-8 text-center text-[14px] text-[#525252]">
          <Link
            href={`${base}${FRANCHISE_CONTACT_PATH}`}
            className="underline decoration-[#C6F24E] decoration-2 underline-offset-4 hover:text-[#0A0A0A]"
          >
            {copy.enterprise(SELF_SERVE_MAX_BUSINESSES)}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
