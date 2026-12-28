'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import { FRANCHISE_CONTACT_PATH, businessCountLabel, extraBusinessYearlyPrice } from '@/lib/plan-catalog';
import { effectiveMonthlyPrice, extrasNeeded, formatMoney, planIncludes } from '@/lib/plan-offer';
import { PLAN_MODULES } from '@/lib/plan-modules-catalog';
import { paynkolayCheckoutHref } from '@/lib/billing/checkout-href';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';

interface Props {
  locale: 'tr' | 'en';
  plans: PublicPlan[];
  /**
   * English page only: what the card is charged in Turkish lira, per plan id
   * (from the same rows; the page itself shows USD for reference).
   */
  lira?: Record<string, { monthly: number; yearlyTotal: number }>;
}

type Billing = 'monthly' | 'yearly';

const COPY = {
  tr: {
    heading: 'Paketinizi seçin',
    billingLabel: 'Ödeme dönemi',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    suffix: { monthly: '/ay', yearly: '/yıl' },
    vatIncluded: ', KDV dahil',
    recommended: 'Denemedeki her şey açık kalır',
    trial: '14 gün ücretsiz deneyin',
    subscribe: 'Kartla ödeyin',
    continuePlan: (price: string) => `Bu paketle devam edin, ${price}`,
    yearlyContact: 'Yıllık ödeme için bize yazın',
    contactFallback: 'Bize yazın',
    toPanel: 'Panele dönün',
    teamNote: 'Ödemeyi hesap sahibi yapar.',
    contractNote: 'Paketinizi ve ödemenizi ekibimiz düzenliyor.',
    turnsOff: (names: string) => `Bu pakete geçince kapanır: ${names}. Verileri silinmez.`,
    tooSmall: (owned: number, max: number) => `${owned} işletmeniz var; bu paket en çok ${max} işletme kapsar`,
    businessCount: 'İşletme sayısı',
    fewer: 'Bir işletme azalt',
    more: 'Bir işletme ekle',
    countUnit: (n: number) => `${n} işletme`,
    included: (n: number, price: string) => `${n} işletme dahil, her ek işletme ${price}.`,
    ownedNote: (n: number) => `${n} işletmenize göre seçildi.`,
    keptNote: (n: number) => `Şu an ${n} ek işletme için ödüyorsunuz.`,
    maxNote: 'Daha fazla şube için Franchise görüşmesi planlayın.',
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
    tenForTwelve: '12 ay kullanırsınız, 10 ayın fiyatını ödersiniz.',
    yearlySaving: (n: number) => `Aylık ödemeye göre %${n} daha az.`,
    lira: (price: string) => `Kartınızdan Türk lirası çekilir: ${price}, KDV dahil.`,
    liraTotal: (price: string) => `kartınızdan ${price} çekilir`,
    totalLabel: 'Toplam',
    franchisePrice: 'Size özel fiyat',
    franchiseCta: 'Görüşme planlayın',
  },
  en: {
    heading: 'Choose your plan',
    billingLabel: 'Billing period',
    monthly: 'Monthly',
    yearly: 'Yearly',
    suffix: { monthly: '/mo', yearly: '/yr' },
    vatIncluded: ', VAT included',
    recommended: 'Everything from your trial stays on',
    trial: 'Start 14-day free trial',
    subscribe: 'Pay by card',
    continuePlan: (price: string) => `Continue with this plan, ${price}`,
    yearlyContact: 'Contact us for yearly billing',
    contactFallback: 'Contact us',
    toPanel: 'Back to your panel',
    teamNote: 'Only the account owner can pay.',
    contractNote: 'Our team arranges your plan and payment.',
    turnsOff: (names: string) => `Turns off with this plan: ${names}. The data is kept.`,
    tooSmall: (owned: number, max: number) =>
      `You have ${owned} businesses; this plan covers ${max === 1 ? '1 business' : `up to ${max}`}`,
    businessCount: 'Businesses',
    fewer: 'Remove one business',
    more: 'Add one business',
    countUnit: (n: number) => (n === 1 ? '1 business' : `${n} businesses`),
    included: (n: number, price: string) =>
      `${n === 1 ? '1 business' : `${n} businesses`} included, ${price} for each further one.`,
    ownedNote: (n: number) => (n === 1 ? 'Set for your 1 business.' : `Set for your ${n} businesses.`),
    keptNote: (n: number) =>
      n === 1 ? 'You currently pay for 1 extra business.' : `You currently pay for ${n} extra businesses.`,
    maxNote: 'For more branches, book a Franchise meeting.',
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
    tenForTwelve: 'You use it for 12 months and pay for 10.',
    yearlySaving: (n: number) => `${n}% less than paying monthly.`,
    lira: (price: string) => `Charged in Turkish lira: ${price}, VAT included.`,
    liraTotal: (price: string) => `charged as ${price}`,
    totalLabel: 'Total',
    franchisePrice: 'Custom price',
    franchiseCta: 'Book a meeting',
  },
} as const;

function listMonthly(p: PublicPlan): number {
  return p.tryPrices ? p.tryPrices.listMonthly : p.priceMonthly;
}

function yearlyTotalOf(p: PublicPlan): number {
  return p.tryPrices ? p.tryPrices.yearlyTotal : p.priceYearlyTotal;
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
function checkoutAmount(p: PublicPlan, billing: Billing, extras: number): number | null {
  if (p.paymentProvider !== 'paynkolay' || !p.checkout) return null;
  const amount = billing === 'yearly' ? p.checkout.yearlyTry : p.checkout.monthlyTry;
  if (!amount) return null;
  let total = amount;
  if (extras > 0) {
    const unit = p.extraBusiness?.tryMonthly;
    if (unit == null || extras > (p.extraBusiness?.max ?? 0)) return null;
    total += extras * (billing === 'yearly' ? extraBusinessYearlyPrice(unit) : unit);
  }
  return total;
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
 * never drops a paid extra by itself. The yearly tab prints the amount of the
 * year, not a monthly equivalent. A contact-sales plan (Franchise) is a quiet
 * row under the cards.
 */
export default function PricingPlans({ locale, plans, lira }: Props) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  const [billing, setBilling] = useState<Billing>('monthly');
  // Extra businesses picked on each card; unset = what the owner needs (0 for visitors).
  const [chosenExtras, setChosenExtras] = useState<Record<string, number>>({});
  const auth = useMarketingAuth();

  // Who is looking. Until the probe answers, the visitor buttons are shown.
  const signedInUser = !auth.pending && auth.source === 'user';
  // account null = lookup failed: offer checkout, the route still checks the role.
  const ownerMode = signedInUser && (auth.account == null || auth.account.role === 'restaurant_owner');
  const panelMode = !auth.pending && auth.isLoggedIn && !ownerMode;
  const contract = ownerMode && auth.account?.contract === true;
  const ownedBusinesses = ownerMode ? (auth.account?.businessCount ?? 0) : 0;
  // The plan the owner pays for by card now, with its paid extras (null otherwise).
  const currentPlanId = ownerMode ? (auth.account?.currentPlanId ?? null) : null;
  const currentExtras = ownerMode ? (auth.account?.extraBusinesses ?? 0) : 0;
  const savingPlans = plans.filter((p) => yearlySavingPct(p) > 0);
  const savings = savingPlans.map(yearlySavingPct);
  const maxSaving = savings.length > 0 ? Math.max(...savings) : 0;
  const uniformSaving = savings.length > 0 && savings.every((n) => n === savings[0]);
  const allTenForTwelve = savingPlans.length > 0 && savingPlans.every(isTenForTwelve);
  const toggleBadge =
    maxSaving > 0
      ? allTenForTwelve
        ? copy.twoMonthsFree
        : uniformSaving
          ? copy.flatBadge(maxSaving)
          : copy.upToBadge(maxSaving)
      : null;

  const cards = plans.filter((p) => !p.contactSales);
  const contactPlans = plans.filter((p) => p.contactSales);

  return (
    <div>
      <div className="rt-plans-head">
        <h2 id="plans-title" className="rt-t-h2">
          {copy.heading}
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

      <div className="rt-plans" data-cols={Math.min(cards.length, 4)}>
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

          // The plan's own price on top; the businesses are in the total below.
          const yearly = billing === 'yearly';
          const saving = yearlySavingPct(p);
          const hasMonthlyDiscount = effectiveMonthlyPrice(p) < listMonthly(p);
          const ownPrice = yearly ? yearlyTotalOf(p) : effectiveMonthlyPrice(p);
          const extrasTotal = (monthly: number | null | undefined) =>
            extras * (yearly ? extraBusinessYearlyPrice(monthly ?? 0) : (monthly ?? 0));
          const total = ownPrice + extrasTotal(unit);
          // Turkish page: TRY, the currency PayNKolay charges. English: USD,
          // with the lira amount the card is charged next to it.
          const fmt = (v: number) => formatMoney(v, p.tryPrices ? 'TRY' : 'USD', locale);
          const formatTry = (v: number) => formatMoney(v, 'TRY', locale);
          const planLira = lira?.[p.id];
          const ownLira = planLira ? (yearly ? planLira.yearlyTotal : planLira.monthly) : null;
          const totalLira = ownLira != null ? ownLira + extrasTotal(p.extraBusiness?.tryMonthly) : null;
          const businessTotal = (p.maxBusinesses ?? 0) + extras;

          const trialPrimary = isTrialHref(p.buttonHref);
          const primaryHref = trialPrimary
            ? `${base}/auth/register`
            : p.buttonHref.startsWith('http')
              ? p.buttonHref
              : `${base}${p.buttonHref.startsWith('/') ? '' : '/'}${p.buttonHref}`;
          const primaryLabel = trialPrimary ? copy.trial : p.buttonText || copy.contactFallback;
          // Card payment (PayNKolay, TRY) for the selected period and extras, when set up.
          const checkoutTry = checkoutAmount(p, billing, extras);
          const checkoutReady = checkoutTry != null && checkoutTry > 0;
          // Signed out, the checkout route sends the visitor to sign-up with
          // this whole link as `?next=`.
          const checkoutHref = paynkolayCheckoutHref({
            planId: p.id,
            cycle: billing,
            locale,
            extra: extras,
          });
          // Same rule as the checkout route (?payment=plan_too_small).
          const tooSmall = ownerMode && needed == null;
          const tooSmallId = `plan-${p.id}-too-small`;
          // What the owner uses now and this plan does not have (same list as
          // the plan choice in the panel).
          const turnsOff = ownerMode && !contract
            ? PLAN_MODULES.filter((m) => auth.account?.modulesOn.includes(m.key) && !planIncludes(p, m.key)).map((m) => m[locale])
            : [];
          const primaryClass = `rt-btn rt-btn--block ${p.isFeatured ? 'rt-btn--primary' : 'rt-btn--solid'}`;
          const contactLabel = yearly ? copy.yearlyContact : copy.contactFallback;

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
            <article key={p.id} aria-labelledby={`plan-${p.id}`} className="rt-plan" data-on={p.isFeatured || undefined}>
              <div className="rt-plan__main">
                <div className="rt-plan__name">
                  <h3 id={`plan-${p.id}`} className="rt-t-h3">
                    {p.name}
                  </h3>
                  {p.isFeatured ? <p className="rt-plan__tag">{copy.recommended}</p> : null}
                </div>
                <div>
                  <p className="rt-price-card__price">
                    {fmt(ownPrice)}
                    <small>
                      {copy.suffix[billing]}
                      {p.tryPrices ? copy.vatIncluded : ''}
                    </small>
                  </p>
                  {ownLira != null ? <p className="rt-hint mt-3">{copy.lira(formatTry(ownLira))}</p> : null}
                  {!yearly && hasMonthlyDiscount ? (
                    <p className="rt-hint mt-3">
                      {p.discount.label ? `${p.discount.label}, ` : ''}
                      {copy.listPrice}:{' '}
                      <span className="line-through">
                        {fmt(listMonthly(p))}
                        {copy.suffix.monthly}
                      </span>
                    </p>
                  ) : null}
                  {yearly && saving > 0 ? (
                    <p className="rt-hint mt-3">
                      {isTenForTwelve(p) ? copy.tenForTwelve : copy.yearlySaving(saving)}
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
              </div>

              <div className="rt-plan__side">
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
                      {copy.included(p.maxBusinesses, `${fmt(yearly ? extraBusinessYearlyPrice(unit) : unit)}${copy.suffix[billing]}`)}
                      {keptExtras > minExtras
                        ? ` ${copy.keptNote(keptExtras)}`
                        : ownerMode && (needed ?? 0) > 0
                          ? ` ${copy.ownedNote(ownedBusinesses)}`
                          : ''}
                      {extras >= extraMax ? ` ${copy.maxNote}` : ''}
                    </p>
                  </div>
                ) : null}

                <div className="rt-plan__pay">
                  {turnsOff.length > 0 ? <p className="rt-plan__off">{copy.turnsOff(turnsOff.join(', '))}</p> : null}
                  {canAddBusinesses ? (
                    <div className="rt-plan__total" aria-live="polite">
                      <span>
                        {copy.totalLabel}
                        <small>
                          {copy.countUnit(Math.max(1, businessTotal))}
                          {totalLira != null ? `, ${copy.liraTotal(formatTry(totalLira))}` : ''}
                        </small>
                      </span>
                      <strong>
                        {fmt(total)}
                        <small>{copy.suffix[billing]}</small>
                      </strong>
                    </div>
                  ) : null}
                  {contract ? (
                    <>
                      <Link href={`${base}/contact`} className={primaryClass}>
                        {copy.contactFallback}
                      </Link>
                      <p className="rt-hint">{copy.contractNote}</p>
                    </>
                  ) : ownerMode ? (
                    checkoutReady && tooSmall ? (
                      <>
                        <button type="button" disabled aria-describedby={tooSmallId} className={primaryClass}>
                          {copy.continuePlan(formatTry(checkoutTry as number))}
                        </button>
                        <p id={tooSmallId} className="rt-hint">
                          {copy.tooSmall(ownedBusinesses, (p.maxBusinesses ?? 0) + extraMax)}
                        </p>
                      </>
                    ) : checkoutReady ? (
                      <>
                        <a href={checkoutHref} rel="nofollow" className={primaryClass}>
                          {copy.continuePlan(formatTry(checkoutTry as number))}
                        </a>
                        {preInfo}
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
                            {copy.subscribe}, {formatTry(checkoutTry as number)}
                          </a>
                          {preInfo}
                        </>
                      ) : null}
                      {yearly && !checkoutReady ? (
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
        <article key={p.id} aria-labelledby={`plan-${p.id}`} className="rt-price-contact">
          <div>
            <h3 id={`plan-${p.id}`} className="rt-t-h3">
              {p.name}
            </h3>
            <p>{copy.franchisePrice}</p>
          </div>
          <p>{p.features.join('. ')}.</p>
          <Link href={`${base}${FRANCHISE_CONTACT_PATH}`} className="rt-btn rt-btn--outline">
            {copy.franchiseCta}
          </Link>
        </article>
      ))}
    </div>
  );
}
