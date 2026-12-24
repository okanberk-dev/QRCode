'use client';

import { useState, type ReactNode } from 'react';
import { Check, Minus } from 'lucide-react';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import PreContractInfo from '@/components/dashboard/billing/PreContractInfo';
import { moduleCopy } from '@/lib/module-overview';
import {
  basketSummary,
  yearlyFreeMonths,
  type BasketCycle,
  type BasketOption,
  type ModuleBasket,
} from '@/lib/module-basket';
import { FRANCHISE_CONTACT_PATH, SELF_SERVE_MAX_BUSINESSES } from '@/lib/plan-catalog';
import { formatMoney } from '@/lib/plan-offer';
import type { PlanModuleKey } from '@/lib/plan-modules-catalog';

type Locale = 'tr' | 'en';

const CYCLES: readonly BasketCycle[] = ['monthly', 'yearly'];

const COPY = {
  tr: {
    cycle: 'Ödeme dönemi',
    monthly: 'Aylık',
    yearly: 'Yıllık',
    freeMonths: (n: number) => `${n} ay ücretsiz`,
    perMonth: '/ay',
    perYear: '/yıl',
    current: 'Paketiniz',
    fits: 'Size uygun',
    has: (name: string) => `${name} bu pakette.`,
    keepsTrial: 'Denemedeki her şey açık kalır.',
    covers: (n: number) => `${n} işletme için.`,
    charged: (lira: string) => `Kartınızdan ${lira} çekilir.`,
    breakdown: (businesses: number, plan: string, extra: number, extraAmount: string) =>
      `${businesses} işletmeniz için: paket ${plan}, ${extra} ek işletme ${extraAmount}.`,
    everythingIn: (plan: string) => `${plan} paketindeki her şey`,
    turnsOff: (names: string) => `Kapanır: ${names}`,
    choose: (plan: string) => `${plan} ile devam et`,
    paying: 'Şu an ödediğiniz paket',
    toYearly: 'Yıllık ödemeye geç',
    toMonthly: 'Aylık ödemeye geç',
    afterTrial: 'Şimdi öderseniz kalan deneme günleriniz kaybolmaz; dönem deneme bitince başlar.',
    change: 'Paketi ya da dönemi değiştirirseniz yeni dönem bugün başlar, kalan günlerinizin değeri ona eklenir.',
    changeAfterTrial: 'Paketi değiştirirseniz yeni dönem deneme bitince başlar, önceki ödemenizin değeri ona eklenir.',
    now: 'Ödeyince bütün işletmelerinizde açılır.',
    terms: 'Fiyatlara KDV dahildir. Kartınızdan sonradan kendiliğinden para çekilmez.',
    dataKept: 'Kapanan modüllerin verileri silinmez.',
    franchise: (n: number) => `${n} işletmeden fazlası ve franchise için fiyatı görüşmede belirleriz.`,
    meeting: 'Görüşme planlayın',
  },
  en: {
    cycle: 'Billing period',
    monthly: 'Monthly',
    yearly: 'Yearly',
    freeMonths: (n: number) => `${n} ${n === 1 ? 'month' : 'months'} free`,
    perMonth: '/mo',
    perYear: '/yr',
    current: 'Your plan',
    fits: 'Fits you',
    has: (name: string) => `${name}: in this plan.`,
    keepsTrial: 'Everything from your trial stays on.',
    covers: (n: number) => `For ${n} ${n === 1 ? 'business' : 'businesses'}.`,
    charged: (lira: string) => `Your card is charged ${lira}.`,
    breakdown: (businesses: number, plan: string, extra: number, extraAmount: string) =>
      `For your ${businesses} businesses: plan ${plan}, ${extra} extra ${extra === 1 ? 'business' : 'businesses'} ${extraAmount}.`,
    everythingIn: (plan: string) => `Everything in ${plan}`,
    turnsOff: (names: string) => `Turns off: ${names}`,
    choose: (plan: string) => `Continue with ${plan}`,
    paying: 'The plan you pay for now',
    toYearly: 'Switch to yearly',
    toMonthly: 'Switch to monthly',
    afterTrial: 'Pay now and you keep your remaining trial days; the period starts when the trial ends.',
    change: 'If you change the plan or the period, the new one starts today and the value of your remaining days is added to it.',
    changeAfterTrial: 'If you change the plan, the new period starts when the trial ends and the value of your earlier payment is added to it.',
    now: 'It turns on for all your businesses as soon as you pay.',
    terms: 'VAT is included. Payment is taken in Turkish lira, and your card is never charged again by itself.',
    dataKept: 'The data of modules that turn off is kept.',
    franchise: (n: number) => `For more than ${n} businesses and franchises we agree the price in a meeting.`,
    meeting: 'Book a meeting',
  },
} as const;

/**
 * The paid plans side by side (CLAUDE.md §15.2): one total for all of the
 * owner's businesses, what each plan opens and turns off, and one black button
 * on the plan that fits. Used by the Modüller page and the billing card's plan
 * window; every amount and link comes from src/lib/module-basket.ts.
 */
export default function PlanChoice({
  basket,
  locale,
  wanted,
  intro,
  surface = 'canvas',
}: {
  basket: ModuleBasket;
  locale: Locale;
  /** A module page sent the owner here for this module: a plan that has it fits. */
  wanted?: string;
  /** Left of the monthly / yearly switch. */
  intro?: ReactNode;
  /** `card` inside a window, where the cards need their own gray. */
  surface?: 'canvas' | 'card';
}) {
  const t = COPY[locale];
  const [cycle, setCycle] = useState<BasketCycle>(basket.cycle);
  const freeMonths = yearlyFreeMonths(basket, locale);
  const anyOff = basket.options.some((o) => o.turnsOff.length > 0);

  // The suggested plan, unless the owner came for a module it does not have.
  const withWanted = basket.options.filter((o) => o.modules.some((m) => m === wanted));
  const fitId =
    withWanted.length === 0 || withWanted.some((o) => o.planId === basket.suggestedPlanId)
      ? basket.suggestedPlanId
      : withWanted[0].planId;

  const start = basket.running
    ? basket.afterTrial
      ? t.changeAfterTrial
      : t.change
    : basket.afterTrial
      ? t.afterTrial
      : t.now;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        {intro}
        <fieldset className="shrink-0">
          <legend className="sr-only">{t.cycle}</legend>
          <div className={`flex gap-1 rounded-full p-1 ${surface === 'card' ? 'bg-pn-canvas' : 'bg-[#F1F1F1] sm:bg-white'}`}>
            {CYCLES.map((value) => (
              <label
                key={value}
                className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pn-ink ${
                  cycle === value ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-[#EDEDED]'
                }`}
              >
                <input
                  type="radio"
                  name="plan-cycle"
                  value={value}
                  checked={cycle === value}
                  onChange={() => setCycle(value)}
                  className="sr-only"
                />
                {value === 'yearly' ? t.yearly : t.monthly}
                {value === 'yearly' && freeMonths && (
                  <span className={`ml-1.5 text-[12px] font-normal ${cycle === value ? 'text-white/75' : 'text-pn-muted'}`}>
                    {t.freeMonths(freeMonths)}
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <ul className="grid gap-2.5 md:grid-cols-2 md:grid-rows-[auto_auto_1fr_auto]">
        {basket.options.map((option, i) => (
          <PlanCard
            key={option.planId}
            basket={basket}
            option={option}
            smaller={basket.options[i - 1]}
            cycle={cycle}
            fits={option.planId === fitId}
            wanted={wanted}
            locale={locale}
            surface={surface}
          />
        ))}
      </ul>

      <div className="max-w-[88ch] space-y-1.5 text-[13px] leading-[1.55] text-pn-muted">
        <p>
          {start} {t.terms} {anyOff && t.dataKept}
        </p>
        <p>
          {t.franchise(SELF_SERVE_MAX_BUSINESSES)}{' '}
          <a href={`/${locale}${FRANCHISE_CONTACT_PATH}`} className="text-pn-ink underline underline-offset-2">
            {t.meeting}
          </a>
        </p>
        <PreContractInfo locale={locale} />
      </div>
    </div>
  );
}

function PlanCard({
  basket,
  option,
  smaller,
  cycle,
  fits,
  wanted,
  locale,
  surface,
}: {
  basket: ModuleBasket;
  option: BasketOption;
  /** The next cheaper plan, when there is one. */
  smaller?: BasketOption;
  cycle: BasketCycle;
  fits: boolean;
  wanted?: string;
  locale: Locale;
  surface: 'canvas' | 'card';
}) {
  const t = COPY[locale];
  const summary = basketSummary(basket, option.planId, cycle, locale);
  const money = (value: number) => formatMoney(value, basket.currency, locale);
  const name = (key: PlanModuleKey) => moduleCopy(key, locale).name;
  const current = option.planId === basket.currentPlanId;
  const wantedKey = option.modules.find((m) => m === wanted);
  const [plan, extra] = summary.lines;

  const about =
    fits && wantedKey
      ? t.has(name(wantedKey))
      : basket.afterTrial && !basket.running && option.turnsOff.length === 0
        ? t.keepsTrial
        : option.description;

  const builds = !!smaller && smaller.modules.every((m) => option.modules.includes(m));
  const opens = [
    ...(builds ? [t.everythingIn(smaller.planName)] : []),
    ...option.modules.filter((m) => !builds || !smaller.modules.includes(m)).map(name),
  ];

  return (
    <li
      className={`${
        surface === 'card' ? 'rounded-[24px] bg-pn-canvas' : 'bz-card'
      } grid content-start gap-5 p-5 sm:p-6 md:row-span-4 md:grid-rows-subgrid`}
    >
      <div>
        <div className="flex min-h-7 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="pn-card-title text-pn-ink">{option.planName}</h3>
          {(current || (fits && !basket.running)) && (
            <span
              className={`rounded-full px-2.5 py-1 text-[12px] font-medium leading-none ${
                current ? 'bg-pn-accent text-white' : 'bg-pn-olive text-pn-ink'
              }`}
            >
              {current ? t.current : t.fits}
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[14px] leading-[1.5] text-pn-muted">{about}</p>
      </div>

      <div>
        <PanoNumber
          value={`${money(summary.total)}${cycle === 'yearly' ? t.perYear : t.perMonth}`}
          locale={locale}
          className="text-[34px] leading-none text-pn-ink"
        />
        <p className="mt-2 text-[13px] leading-[1.5] text-pn-muted">
          {extra
            ? t.breakdown(basket.businesses, money(plan.amount), option.extra, money(extra.amount))
            : t.covers(basket.businesses)}
          {option.lira && <> {t.charged(formatMoney(option.lira[cycle], 'TRY', locale))}</>}
        </p>
      </div>

      <ul className="space-y-2 border-t border-pn-line pt-5 text-[14px] leading-[1.45]">
        {opens.map((line) => (
          <li key={line} className="flex items-start gap-2.5 text-pn-ink">
            <Check size={16} strokeWidth={2.25} className="mt-0.5 shrink-0" aria-hidden="true" />
            {line}
          </li>
        ))}
        {option.turnsOff.length > 0 && (
          <li className="flex items-start gap-2.5 text-pn-muted">
            <Minus size={16} strokeWidth={2.25} className="mt-0.5 shrink-0" aria-hidden="true" />
            {t.turnsOff(option.turnsOff.map(name).join(', '))}
          </li>
        )}
      </ul>

      {summary.href ? (
        // A plain anchor: the checkout route answers with the payment page (CLAUDE.md §44).
        <a href={summary.href} rel="nofollow" className={`${fits ? 'bz-btn-primary' : `bz-btn ${surface === 'card' ? '!bg-white' : ''}`} w-full`}>
          {!current ? t.choose(option.planName) : cycle === 'yearly' ? t.toYearly : t.toMonthly}
        </a>
      ) : (
        <p className="flex min-h-11 items-center justify-center text-[14px] font-medium text-pn-muted">{t.paying}</p>
      )}
    </li>
  );
}
