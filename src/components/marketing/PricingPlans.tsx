'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check } from 'lucide-react';
import type { PublicPlan } from '@/lib/subscription-plans';
import { businessCountLabel } from '@/lib/plan-catalog';
import { effectiveMonthlyPrice } from '@/lib/plan-offer';
import { useMarketingAuth } from '@/hooks/useMarketingAuth';

interface Props {
  locale: 'tr' | 'en';
  plans: PublicPlan[];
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
    tooSmall: (owned: number, max: number) => `${owned} işletmeniz var; bu paket ${max} işletme kapsar`,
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
    enterprise: '10’dan fazla işletmeniz mi var? Size özel fiyat için bize yazın.',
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
    enterprise: 'More than 10 businesses? Write to us for a custom price.',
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
 */
function formatTry(value: number, locale: 'tr' | 'en'): string {
  return new Intl.NumberFormat(locale === 'tr' ? 'tr-TR' : 'en-US', {
    style: 'currency',
    currency: 'TRY',
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export default function PricingPlans({ locale, plans }: Props) {
  const copy = COPY[locale];
  const base = `/${locale}`;
  const [billing, setBilling] = useState<Billing>('monthly');
  const auth = useMarketingAuth();

  // Who is looking. Until the probe answers, the visitor buttons are shown.
  const signedInUser = !auth.pending && auth.source === 'user';
  // account null = lookup failed: offer checkout, the route still checks the role.
  const ownerMode = signedInUser && (auth.account == null || auth.account.role === 'restaurant_owner');
  const panelMode = !auth.pending && auth.isLoggedIn && !ownerMode;
  const ownedBusinesses = ownerMode ? (auth.account?.businessCount ?? 0) : 0;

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
          const monthly = effectiveMonthlyPrice(p);
          const hasMonthlyDiscount = monthly < listMonthly(p);
          const saving = yearlySavingPct(p);
          const price = billing === 'monthly' ? monthly : yearlyMonthlyOf(p);
          // Turkish page: TRY, the currency PayNKolay charges. English: USD.
          const fmt = (v: number) => (p.tryPrices ? formatTry(v, locale) : formatUsd(v));
          // "Ritim" plan cards: all light; the featured one gets a 2 px brand border + flag.
          const dark = false;
          const featured = p.isFeatured;

          const trialPrimary = isTrialHref(p.buttonHref);
          const primaryHref = trialPrimary
            ? `${base}/auth/register`
            : p.buttonHref.startsWith('http')
              ? p.buttonHref
              : `${base}${p.buttonHref.startsWith('/') ? '' : '/'}${p.buttonHref}`;
          const primaryLabel = trialPrimary ? copy.trial : p.buttonText || copy.contactFallback;
          // Card payment (PayNKolay, TRY) for the selected period, when set up.
          const checkoutTry =
            p.paymentProvider === 'paynkolay' && p.checkout
              ? billing === 'yearly'
                ? p.checkout.yearlyTry
                : p.checkout.monthlyTry
              : null;
          const checkoutReady = checkoutTry != null && checkoutTry > 0;
          const checkoutHref = `/api/billing/paynkolay/checkout?planId=${encodeURIComponent(p.id)}&cycle=${billing}&locale=${locale}`;
          // Same rule as the checkout route (?payment=plan_too_small).
          const tooSmall =
            ownerMode && p.maxBusinesses != null && ownedBusinesses > p.maxBusinesses;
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
                className="underline decoration-[#C6F24E] decoration-2 underline-offset-2 hover:text-[#0A0A0A]"
              >
                {copy.preInfo.contract}
              </Link>
              {copy.preInfo.middle}
              <Link
                href={`${base}/iade-iptal-politikasi`}
                className="underline decoration-[#C6F24E] decoration-2 underline-offset-2 hover:text-[#0A0A0A]"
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
              className={`relative flex flex-col rounded-[var(--rt-r-lg)] bg-[image:var(--rt-grad-plan-card)] p-6 text-[var(--rt-ink-900)] sm:p-8 ${
                featured ? 'mt-3 border-2 border-[var(--rt-brand-500)] md:mt-0' : 'border border-[var(--rt-line)]'
              }`}
            >
              {featured ? (
                <span className="rt-badge absolute -top-[11px] left-6 bg-[#C6F24E] text-[#0A0A0A] sm:left-8">
                  {copy.recommended}
                </span>
              ) : null}

              <div className="flex items-start justify-between gap-3">
                <h3 id={`plan-${p.id}`} className="rt-t-h5">
                  {p.name}
                </h3>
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
                <p className={`mt-2 text-[15px] leading-[1.55] md:min-h-[3.1em] ${muted}`}>{p.description}</p>
              ) : null}

              <div className={`mt-6 border-b pb-6 ${dark ? 'border-white/10' : 'border-[#EDEDED]'}`}>
                <p className="flex items-baseline gap-1.5">
                  <span
                    className={`text-[48px] leading-none tabular-nums ${
                      dark ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'
                    }`}
                  >
                    {price === 0 ? copy.free : fmt(price)}
                  </span>
                  {price > 0 ? (
                    <span className={`text-[15px] ${muted}`}>
                      {copy.perMonth}
                      {p.tryPrices ? copy.vatIncluded : ''}
                    </span>
                  ) : null}
                </p>
                {billing === 'monthly' && hasMonthlyDiscount ? (
                  <p className={`mt-2 text-[13px] ${muted}`}>
                    {copy.listPrice}:{' '}
                    <span className="line-through">
                      {fmt(listMonthly(p))}
                      {copy.perMonth}
                    </span>
                  </p>
                ) : null}
                {billing === 'yearly' && yearlyTotalOf(p) > 0 ? (
                  <p className={`mt-2 text-[13px] leading-[1.5] ${muted}`}>
                    {copy.yearlyTotal(fmt(yearlyTotalOf(p)))}
                    {saving > 0
                      ? ` · ${isTenForTwelve(p) ? copy.twoMonthsFree : copy.yearlySaving(saving)}`
                      : ''}
                  </p>
                ) : null}
              </div>

              {p.maxBusinesses != null ? (
                <p className={`mt-6 text-[15px] font-semibold ${dark ? 'text-[#C6F24E]' : 'text-[#0A0A0A]'}`}>
                  {businessCountLabel(p.maxBusinesses, locale)}
                </p>
              ) : null}
              {p.features.length > 0 ? (
                <ul className={`${p.maxBusinesses != null ? 'mt-4' : 'mt-6'} flex-1 space-y-3`}>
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

              <div className="mt-8 space-y-3">
                {ownerMode ? (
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
                        {copy.tooSmall(ownedBusinesses, p.maxBusinesses as number)}
                      </p>
                    </>
                  ) : checkoutReady ? (
                    <>
                      <a href={checkoutHref} rel="nofollow" className={primaryClass}>
                        {copy.continuePlan(formatTry(checkoutTry as number, locale))}
                      </a>
                      {preInfo}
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
      <p className="mt-8 text-center text-[14px] text-[#525252]">
        <Link href={`${base}/contact`} className="underline decoration-[#C6F24E] decoration-2 underline-offset-4 hover:text-[#0A0A0A]">
          {copy.enterprise}
        </Link>
      </p>
    </div>
  );
}
