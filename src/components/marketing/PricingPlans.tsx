'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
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
import { moduleName } from '@/lib/module-addon-copy';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';
import { SitePhoto } from '@/components/marketing/ritim/blocks';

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
    heading: 'Paketinizi seçin',
    buildHeading: 'Paketinizi oluşturun',
    billingLabel: 'Ödeme dönemi',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    perMonth: '/ay',
    vatIncluded: ', KDV dahil',
    free: 'Ücretsiz',
    recommended: 'Çoğu işletme için',
    trial: '14 gün ücretsiz deneyin',
    subscribe: 'Kartla ödeyin',
    continuePlan: (price: string) => `Bu paketle devam edin, ${price}`,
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
    addonChip: (name: string, price: string) => `${name}, ${price}/ay`,
    freeBaseIncluded: (price: string, max: number) => `1 işletme ücretsiz. Ek işletme: ${price}/ay (en çok +${max}).`,
    freeBasePick: 'Modül ya da işletme seçin',
    freeBasePickNote: 'Genel paket ücretsizdir; yalnız seçtiğiniz modüller ve ek işletmeler ödenir.',
    addonsTitleFree: 'Modül ekleyin',
    addonsHintFree: 'İstediğiniz modülü seçin; aylık ödenir ve tüm işletmelerinizde açılır. Mesai takibi ek ücret olmadan yanında gelir.',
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
    totalLabel: 'Toplam',
    totalSuffix: { monthly: '/ay', yearly: '/yıl' },
    totalItems: (count: string, modules: number) => (modules > 0 ? `${count}, ${modules} modül` : count),
    perBusinessNote: (unit: string, max: number) =>
      `Her işletme ${unit}/ay eklenir. ${max} işletmeden fazlası için Franchise.`,
    franchisePrice: 'Size özel fiyat',
    franchiseSub: 'Şube sayınıza ve ihtiyacınıza göre görüşmede belirlenir.',
    franchiseCta: 'Görüşme planlayın',
    franchiseNote: 'Genellikle bir iş günü içinde dönüş yaparız.',
  },
  en: {
    heading: 'Choose your plan',
    buildHeading: 'Build your plan',
    billingLabel: 'Billing period',
    monthly: 'Monthly',
    yearly: 'Yearly',
    perMonth: '/mo',
    vatIncluded: ', VAT included',
    free: 'Free',
    recommended: 'For most businesses',
    trial: 'Start 14-day free trial',
    subscribe: 'Pay by card',
    continuePlan: (price: string) => `Continue with this plan, ${price}`,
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
    addonChip: (name: string, price: string) => `${name}, ${price}/mo`,
    freeBaseIncluded: (price: string, max: number) => `1 business free. Extra business: ${price}/mo (up to +${max}).`,
    freeBasePick: 'Pick a module or a business',
    freeBasePickNote: 'The General plan is free; you pay only for the modules and extra businesses you pick.',
    addonsTitleFree: 'Add a module',
    addonsHintFree: 'Pick the modules you want; each is paid monthly and turns on for all your businesses. Staff hours come with any of them at no extra cost.',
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
    totalLabel: 'Total',
    totalSuffix: { monthly: '/mo', yearly: '/yr' },
    totalItems: (count: string, modules: number) =>
      modules > 0 ? `${count}, ${modules} ${modules === 1 ? 'module' : 'modules'}` : count,
    perBusinessNote: (unit: string, max: number) =>
      `Each business adds ${unit}/mo. More than ${max} businesses: Franchise.`,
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
 * Add-on module rows of one plan card (CLAUDE.md §5.2, §15.2;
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
 * toggle rows with their monthly price; picks add to the shown total and go
 * into the checkout link (paynkolayCheckoutHref `modules`), also on a first
 * purchase after the trial. The add-ons a card-paid owner already pays for
 * start selected (cardAddons). With one plan to buy (Genel) the card is wide:
 * the plan on the left, modules, businesses and the running total on the
 * right. A contact-sales plan (Franchise) is a row under the cards.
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
  // Add-on modules picked on each card; unset = the add-ons the owner already pays for.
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

  // One plan to buy (Genel): a wide card with the modules next to it. Several: columns.
  const cards = plans.filter((p) => !p.contactSales);
  const contactPlans = plans.filter((p) => p.contactSales);
  const wide = cards.length === 1;

  return (
    <div>
      <div className="rt-plans-head">
        <h2 id="plans-title" className="rt-t-h2">
          {wide ? copy.buildHeading : copy.heading}
        </h2>
        <div role="group" aria-label={copy.billingLabel} className="rt-segmented">
          <button type="button" aria-pressed={billing === 'monthly'} onClick={() => setBilling('monthly')}>
            {copy.monthly}
          </button>
          <button type="button" aria-pressed={billing === 'yearly'} onClick={() => setBilling('yearly')}>
            {copy.yearly}
            {toggleBadge ? <span className="rt-segmented__note">{toggleBadge}</span> : null}
          </button>
        </div>
      </div>

      <div className="rt-plans" data-cols={wide ? undefined : Math.min(cards.length, 4)}>
        {cards.map((p) => {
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

          // Add-on modules (CLAUDE.md §5.2, §15.2): one row for each module this
          // plan does not include but sells; picks change the total and go into
          // the card payment link. A plan without card payment sells none.
          const sellsByCard = p.paymentProvider === 'paynkolay' && !!p.checkout && ((p.checkout.monthlyTry ?? 0) > 0 || p.freeBase === true);
          const addons = cardAddons({
            offers: sellsByCard ? planAddonOffers(p, addonRows) : [],
            chosen: chosenAddons[p.id],
            owned: ownedAddons,
            usd: !p.tryPrices,
          });
          const toggleModule = (key: string) =>
            setChosenAddons((prev) => ({ ...prev, [p.id]: toggleAddon(addons.selected, key) }));

          // The plan's own price on top; everything picked is in the total below.
          const hasMonthlyDiscount = effectiveMonthlyPrice(p) < listMonthly(p);
          const saving = yearlySavingPct(p);
          const ownPrice = billing === 'monthly' ? effectiveMonthlyPrice(p) : yearlyMonthlyOf(p);
          const monthlyTotal = effectiveMonthlyPrice(p) + extras * (unit ?? 0) + addons.monthlyShown;
          const yearlyTotal =
            yearlyTotalOf(p) + (unit != null ? extras * extraBusinessYearlyPrice(unit) : 0) + addonYearlyPrice(addons.monthlyShown);
          const total = billing === 'monthly' ? monthlyTotal : yearlyTotal;
          // Turkish page: TRY, the currency PayNKolay charges. English: USD.
          const fmt = (v: number) => (p.tryPrices ? formatTry(v, locale) : formatUsd(v));
          // Per-business pricing: one business in the plan price and every
          // further business at the same price (CLAUDE.md §15.2).
          const perBusiness =
            canAddBusinesses && p.maxBusinesses === 1 && unit != null && unit === effectiveMonthlyPrice(p);
          const businessTotal = (p.maxBusinesses ?? 0) + extras;
          const picks = canAddBusinesses || addons.shown.length > 0;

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
          const primaryClass = 'rt-btn rt-btn--block rt-btn--primary';
          const contactLabel = billing === 'yearly' && total > 0 ? copy.yearlyContact : copy.contactFallback;

          // Pre-contract information (Mesafeli Sözleşmeler Yönetmeliği) next to any pay button.
          const preInfo = (
            <p className="rt-hint">
              {copy.preInfo.before}
              <Link href={`${base}/mesafeli-hizmet-sozlesmesi`} className="rt-link">
                {copy.preInfo.contract}
              </Link>
              {copy.preInfo.middle}
              <Link href={`${base}/iade-iptal-politikasi`} className="rt-link">
                {copy.preInfo.refund}
              </Link>
              {copy.preInfo.after}
            </p>
          );

          return (
            <article key={p.id} aria-labelledby={`plan-${p.id}`} className="rt-plan" data-wide={wide || undefined}>
              <div className="rt-plan__main">
                {!wide && p.isFeatured ? <p className="rt-plan__tag">{copy.recommended}</p> : null}
                <h3 id={`plan-${p.id}`} className="rt-t-h3">
                  {p.name}
                </h3>
                <div>
                  <p className="rt-price-card__price">
                    {ownPrice === 0 ? copy.free : fmt(ownPrice)}
                    {ownPrice > 0 ? (
                      <small>
                        {perBusiness ? copy.perBusiness : copy.perMonth}
                        {p.tryPrices ? copy.vatIncluded : ''}
                      </small>
                    ) : null}
                  </p>
                  {billing === 'monthly' && hasMonthlyDiscount ? (
                    <p className="rt-hint mt-3">
                      {p.discount.label ? `${p.discount.label}, ` : ''}
                      {copy.listPrice}:{' '}
                      <span className="line-through">
                        {fmt(listMonthly(p))}
                        {perBusiness ? copy.perBusiness : copy.perMonth}
                      </span>
                    </p>
                  ) : null}
                  {billing === 'yearly' && saving > 0 ? (
                    <p className="rt-hint mt-3">
                      {copy.yearlyTotal(fmt(yearlyTotalOf(p)))}
                      {', '}
                      {isTenForTwelve(p) ? copy.twoMonthsFree.toLocaleLowerCase(locale) : copy.yearlySaving(saving)}
                    </p>
                  ) : null}
                </div>
                {p.description ? <p className="rt-price-card__meta">{p.description}</p> : null}
                {p.features.length > 0 ? (
                  <ul className="rt-checklist">
                    {p.features.map((feat, i) => (
                      <li key={`${p.id}-${i}`}>{feat}</li>
                    ))}
                  </ul>
                ) : null}
                {!canAddBusinesses && p.maxBusinesses != null ? (
                  <p className="rt-price-card__meta">{businessCountLabel(p.maxBusinesses, locale)}</p>
                ) : null}
                {wide ? (
                  <figure className="rt-photo rt-plan__photo">
                    <SitePhoto name="qr-seti" locale={locale} sizes="(max-width: 1023px) 92vw, 500px" />
                  </figure>
                ) : null}
              </div>

              <div className="rt-plan__side">
                {addons.shown.length > 0 ? (
                  <div>
                    <p id={`plan-${p.id}-addons`} className="rt-t-h5">
                      {p.freeBase ? copy.addonsTitleFree : copy.addonsTitle}
                    </p>
                    <p className="rt-hint mt-2">
                      {ownerMode && auth.account?.plan === 'trial'
                        ? copy.addonsHintTrialOwner
                        : p.freeBase
                          ? copy.addonsHintFree
                          : trialView
                            ? copy.addonsHintTrial
                            : copy.addonsHint}
                    </p>
                    <ul className="rt-modules mt-5" aria-labelledby={`plan-${p.id}-addons`}>
                      {addons.shown.map((o) => {
                        const name = locale === 'tr' ? o.nameTr : o.nameEn;
                        const addonPrice = formatAddonPrice(o, locale);
                        return (
                          <li key={o.key}>
                            <button
                              type="button"
                              aria-pressed={addons.selected.includes(o.key)}
                              aria-label={copy.addonChip(name, addonPrice)}
                              disabled={tooSmall}
                              onClick={() => toggleModule(o.key)}
                            >
                              <span>{name}</span>
                              <span>
                                {addonPrice}
                                {copy.perMonth}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}

                {canAddBusinesses && p.maxBusinesses != null && unit != null ? (
                  <div>
                    <div className="rt-stepper-row">
                      <span id={`plan-${p.id}-count`} className="rt-t-h5">
                        {copy.businessCount}
                      </span>
                      <div role="group" aria-labelledby={`plan-${p.id} plan-${p.id}-count`} className="rt-stepper">
                        <button
                          type="button"
                          onClick={() => setExtras(extras - 1)}
                          disabled={extras <= minExtras || tooSmall}
                          aria-label={copy.fewer}
                        >
                          <Minus size={18} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <output aria-live="polite">
                          <span aria-hidden="true">{businessTotal}</span>
                          <span className="sr-only">{copy.countUnit(businessTotal)}</span>
                        </output>
                        <button
                          type="button"
                          onClick={() => setExtras(extras + 1)}
                          disabled={extras >= extraMax || tooSmall}
                          aria-label={copy.more}
                        >
                          <Plus size={18} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <p className="rt-hint mt-2">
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
                ) : null}

                <div className="rt-plan__pay">
                  {picks ? (
                    <div className="rt-plan__total" aria-live="polite">
                      <span>
                        {copy.totalLabel}
                        <small>{copy.totalItems(copy.countUnit(Math.max(1, businessTotal)), addons.selected.length)}</small>
                      </span>
                      <strong>
                        {total <= 0 ? copy.free : fmt(total)}
                        {total > 0 ? <small>{copy.totalSuffix[billing]}</small> : null}
                      </strong>
                    </div>
                  ) : null}
                  {ownerMode ? (
                    checkoutReady && tooSmall ? (
                      <>
                        <button type="button" disabled aria-describedby={tooSmallId} className={primaryClass}>
                          {copy.continuePlan(formatTry(checkoutTry as number, locale))}
                        </button>
                        <p id={tooSmallId} className="rt-hint">
                          {copy.tooSmall(ownedBusinesses, (p.maxBusinesses ?? 0) + extraMax)}
                        </p>
                      </>
                    ) : checkoutReady ? (
                      <>
                        <a href={checkoutHref} rel="nofollow" className={primaryClass}>
                          {copy.continuePlan(formatTry(checkoutTry as number, locale))}
                        </a>
                        {addons.kept.length > 0 ? (
                          <p className="rt-hint">{copy.addonsKept(addons.kept.map((k) => moduleName(k, locale)).join(', '))}</p>
                        ) : null}
                        {preInfo}
                      </>
                    ) : p.freeBase && !tooSmall ? (
                      <>
                        <button type="button" disabled className={primaryClass}>
                          {copy.freeBasePick}
                        </button>
                        <p className="rt-hint">{copy.freeBasePickNote}</p>
                      </>
                    ) : (
                      <Link href={trialPrimary ? `${base}/contact` : primaryHref} className={primaryClass}>
                        {trialPrimary ? contactLabel : primaryLabel}
                      </Link>
                    )
                  ) : panelMode ? (
                    <>
                      <a href={auth.source === 'admin' ? '/admin/dashboard' : `${base}/dashboard`} className={primaryClass}>
                        {copy.toPanel}
                      </a>
                      {auth.source === 'user' ? <p className="rt-hint">{copy.teamNote}</p> : null}
                    </>
                  ) : (
                    <>
                      <Link href={primaryHref} rel={trialPrimary ? 'nofollow' : undefined} className={primaryClass}>
                        {primaryLabel}
                      </Link>
                      {checkoutReady ? (
                        <>
                          <a href={checkoutHref} rel="nofollow" className="rt-btn rt-btn--block rt-btn--outline">
                            {copy.subscribe}, {formatTry(checkoutTry as number, locale)}
                          </a>
                          {preInfo}
                        </>
                      ) : null}
                      {billing === 'yearly' && total > 0 && !checkoutReady ? (
                        <Link href={`${base}/contact`} className="rt-btn rt-btn--block rt-btn--outline">
                          {copy.yearlyContact}
                        </Link>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Franchise: no price, a meeting (CLAUDE.md §15.2). */}
      {contactPlans.map((p) => (
        <article key={p.id} aria-labelledby={`plan-${p.id}`} className="rt-plan-contact">
          <div>
            <h3 id={`plan-${p.id}`} className="rt-t-h3">
              {p.name}
            </h3>
            <p className="rt-plan-contact__price">{copy.franchisePrice}</p>
            <p className="rt-price-card__meta">{copy.franchiseSub}</p>
            <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-btn rt-btn--solid">
              {copy.franchiseCta}
            </Link>
            <p className="rt-hint">{copy.franchiseNote}</p>
          </div>
          <div>
            {p.description ? <p className="rt-price-card__meta">{p.description}</p> : null}
            {p.features.length > 0 ? (
              <ul className="rt-checklist rt-checklist--cols">
                {p.features.map((feat, i) => (
                  <li key={`${p.id}-${i}`}>{feat}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </article>
      ))}

      {maxCoverage > 0 && contactPlans.length === 0 ? (
        <p className="mt-8">
          <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-link">
            {copy.enterprise(SELF_SERVE_MAX_BUSINESSES)}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
