'use client';

import { useEffect, useState, type RefObject } from 'react';
import { PanoNumber } from '@/components/panel/pano/PanoNumber';
import { moduleCopy } from '@/lib/module-overview';
import { basketSummary, yearlySaving, type BasketCycle, type ModuleBasket } from '@/lib/module-basket';
import { formatMoney } from '@/lib/plan-offer';
import { MEMBERSHIP_MODULES, type PlanModuleKey } from '@/lib/plan-modules-catalog';

type Locale = 'tr' | 'en';

const CYCLES: readonly BasketCycle[] = ['monthly', 'yearly'];

function copy(locale: Locale) {
  return locale === 'tr'
    ? {
        picked: 'Seçtikleriniz',
        paying: 'Şu an ödediğiniz',
        cycle: 'Ödeme dönemi',
        monthly: 'Aylık',
        yearly: 'Yıllık',
        plan: (name: string) => `${name} paket`,
        extra: (n: number) => `${n} ek işletme`,
        extraHint: (plan: string, included: number | null, each: string) =>
          `${plan} pakete ${included ?? 1} işletme dahil, sonraki her işletme ${each}`,
        included: 'Dahil',
        total: 'Toplam',
        perMonth: '/ay',
        perYear: '/yıl',
        vat: 'KDV dahil',
        saving: (amount: string) => `Yıllık öderseniz yılda ${amount} az ödersiniz.`,
        yearlyHint: '12 ay kullanır, 10 ay ödersiniz.',
        pay: 'Ödemeye geç',
        emptyFree: (plan: string, many: boolean) =>
          `Henüz modül seçmediniz. Seçmezseniz ödeme de yok: ${plan} paket ücretsiz, ${many ? 'işletmeleriniz' : 'işletmeniz'} açık kalır.`,
        emptyRunning: (plan: string) =>
          `Hiçbiri seçili değilken ödeme gerekmez. Ödediğiniz dönem bitince ${plan} pakette ücretsiz devam edersiniz.`,
        unchanged: 'Modül eklemek ya da çıkarmak için listeden seçin; yeni tutarı burada görürsünüz.',
        afterTrial: 'Deneme bitene kadar hepsi açık kalır; ödediğiniz dönem deneme bitince başlar.',
        change: 'Yeni dönem bugün başlar; kalan günlerinizin değeri yeni döneme eklenir.',
        changeAfterTrial: 'Yeni dönem deneme bitince başlar; önceki ödemenizin değeri yeni döneme eklenir.',
        now: 'Ödeyince bütün işletmelerinizde açılır.',
        noAutoCharge: 'Kartınızdan sonradan kendiliğinden para çekilmez.',
        bar: (n: number) => `${n} modül`,
        showSummary: 'Özeti gör',
      }
    : {
        picked: 'Your selection',
        paying: 'What you pay now',
        cycle: 'Billing period',
        monthly: 'Monthly',
        yearly: 'Yearly',
        plan: (name: string) => `${name} plan`,
        extra: (n: number) => `${n} extra ${n === 1 ? 'business' : 'businesses'}`,
        extraHint: (plan: string, included: number | null, each: string) =>
          `${plan} covers ${included ?? 1} ${(included ?? 1) === 1 ? 'business' : 'businesses'}, each further one is ${each}`,
        included: 'Included',
        total: 'Total',
        perMonth: '/mo',
        perYear: '/yr',
        vat: 'VAT included',
        saving: (amount: string) => `Pay yearly and you pay ${amount} less a year.`,
        yearlyHint: 'Use it for 12 months, pay for 10.',
        pay: 'Go to payment',
        emptyFree: (plan: string, many: boolean) =>
          `Nothing picked yet. Pick nothing and there is nothing to pay: the ${plan} plan is free and your ${many ? 'businesses stay' : 'business stays'} open.`,
        emptyRunning: (plan: string) =>
          `With nothing picked there is nothing to pay. When your paid period ends you continue on the free ${plan} plan.`,
        unchanged: 'Pick modules in the list to add or drop them; the new total shows here.',
        afterTrial: 'Everything stays on until the trial ends; the period you pay for starts then.',
        change: 'A new period starts today; the value of your remaining days is added to it.',
        changeAfterTrial: 'The new period starts when the trial ends; the value of your earlier payment is added to it.',
        now: 'It turns on for all your businesses as soon as you pay.',
        noAutoCharge: 'Your card is never charged again by itself.',
        bar: (n: number) => `${n} ${n === 1 ? 'module' : 'modules'}`,
        showSummary: 'See summary',
      };
}

interface BasketProps {
  basket: ModuleBasket;
  picked: readonly PlanModuleKey[];
  cycle: BasketCycle;
  locale: Locale;
}

/**
 * "Seçtikleriniz" — what the owner picked, line by line, with one payment
 * for all of it (src/lib/module-basket.ts). The extra businesses are their
 * own line, so the total never comes as a surprise on the payment page.
 */
export function ModuleBasketCard({
  basket,
  picked,
  cycle,
  locale,
  businesses,
  onCycle,
}: BasketProps & { businesses: number; onCycle: (cycle: BasketCycle) => void }) {
  const t = copy(locale);
  const summary = basketSummary(basket, picked, cycle, locale);
  const money = (value: number) => formatMoney(value, basket.currency, locale);
  const per = cycle === 'yearly' ? t.perYear : t.perMonth;
  const saving = cycle === 'monthly' ? yearlySaving(basket, picked, locale) : 0;

  const startNote = basket.running
    ? basket.afterTrial
      ? t.changeAfterTrial
      : t.change
    : basket.afterTrial
      ? t.afterTrial
      : t.now;

  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="module-basket-title">
      <h2 id="module-basket-title" className="pn-card-title text-pn-ink">
        {summary.changed ? t.picked : t.paying}
      </h2>

      <fieldset className="mt-4">
        <legend className="sr-only">{t.cycle}</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-pn-canvas p-1 max-sm:bg-white">
          {CYCLES.map((value) => (
            <label
              key={value}
              className={`flex min-h-10 cursor-pointer items-center justify-center rounded-full px-3 text-[14px] font-medium transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pn-ink ${
                cycle === value ? 'bg-pn-accent text-white' : 'text-pn-ink hover:bg-[#EDEDED]'
              }`}
            >
              <input
                type="radio"
                name="module-basket-cycle"
                value={value}
                checked={cycle === value}
                onChange={() => onCycle(value)}
                className="sr-only"
              />
              {value === 'yearly' ? t.yearly : t.monthly}
            </label>
          ))}
        </div>
      </fieldset>

      {summary.lines.length === 0 ? (
        <p className="mt-5 text-[14px] leading-[1.55] text-[#737373]">
          {basket.running ? t.emptyRunning(basket.planName) : t.emptyFree(basket.planName, businesses > 1)}
        </p>
      ) : (
        <>
          <dl className="mt-5 space-y-3 text-[14px] leading-snug">
            {summary.lines.map((line) => (
              <div key={line.id} className="flex items-baseline justify-between gap-4">
                <dt className="min-w-0 text-pn-ink">
                  {line.kind === 'plan'
                    ? t.plan(basket.planName)
                    : line.kind === 'extra'
                      ? t.extra(basket.extra)
                      : moduleCopy(line.key!, locale).name}
                  {line.kind === 'extra' && (
                    <span className="mt-0.5 block text-[12px] text-[#737373]">
                      {t.extraHint(basket.planName, basket.included, `${money(basket.extraEach)}${t.perMonth}`)}
                    </span>
                  )}
                </dt>
                <dd className="shrink-0 font-medium text-pn-ink">{money(line.amount)}</dd>
              </div>
            ))}
            {/* What every paid membership brings on top, whatever was picked. */}
            {MEMBERSHIP_MODULES.map((key) => (
              <div key={key} className="flex items-baseline justify-between gap-4">
                <dt className="min-w-0 text-pn-ink">{moduleCopy(key, locale).name}</dt>
                <dd className="shrink-0 font-medium text-[#23863A]">{t.included}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex items-end justify-between gap-4 border-t border-pn-line pt-4" aria-live="polite">
            <p className="text-[14px] leading-snug text-pn-ink">
              {t.total}
              <span className="block text-[12px] text-[#737373]">{t.vat}</span>
            </p>
            <PanoNumber
              value={`${money(summary.total)}${per}`}
              locale={locale}
              className="text-[30px] leading-none text-pn-ink"
            />
          </div>

          {saving > 0 ? (
            <p className="mt-3 text-[13px] leading-[1.5] text-[#737373]">{t.saving(money(saving))}</p>
          ) : (
            cycle === 'yearly' && <p className="mt-3 text-[13px] leading-[1.5] text-[#737373]">{t.yearlyHint}</p>
          )}
        </>
      )}

      {summary.href ? (
        <>
          {/* A plain anchor: the checkout route answers with the payment page (CLAUDE.md §44). */}
          <a href={summary.href} rel="nofollow" className="bz-btn-primary mt-5 w-full">
            {t.pay}
          </a>
          <p className="mt-3 text-[13px] leading-[1.55] text-[#737373]">
            {startNote} {t.noAutoCharge}
          </p>
        </>
      ) : (
        !summary.changed && <p className="mt-4 text-[13px] leading-[1.55] text-[#737373]">{t.unchanged}</p>
      )}
    </section>
  );
}

/**
 * Phones and tablets: the summary sits under the list, so a slim bar above
 * the tab bar keeps the total in sight until the summary itself is.
 */
export function ModuleBasketBar({
  basket,
  picked,
  cycle,
  locale,
  summaryRef,
}: BasketProps & { summaryRef: RefObject<HTMLElement | null> }) {
  const t = copy(locale);
  const [summaryVisible, setSummaryVisible] = useState(true);
  const summary = basketSummary(basket, picked, cycle, locale);
  const show = summary.href != null && !summaryVisible;

  useEffect(() => {
    const el = summaryRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setSummaryVisible(entry.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [summaryRef]);

  if (!show) return null;
  const per = cycle === 'yearly' ? t.perYear : t.perMonth;

  return (
    <div className="fixed inset-x-4 bottom-[calc(var(--dash-bottom-nav-h)+12px)] z-30 flex items-center justify-between gap-3 rounded-full bg-pn-accent py-1.5 pl-5 pr-1.5 text-white lg:hidden">
      <p className="min-w-0 truncate text-[14px]">
        {t.bar(picked.length)}
        <span className="ml-2 font-medium">
          {formatMoney(summary.total, basket.currency, locale)}
          {per}
        </span>
      </p>
      <button
        type="button"
        onClick={() => {
          const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          summaryRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
        }}
        className="bz-btn-lime shrink-0"
      >
        {t.showSummary}
      </button>
    </div>
  );
}
