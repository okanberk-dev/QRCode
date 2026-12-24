'use client';

import Link from 'next/link';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import { moduleCopy, type ModuleOverview } from '@/lib/module-overview';
import { basketSummary } from '@/lib/module-basket';
import { formatMoney } from '@/lib/plan-offer';

/**
 * Owner home card about the plans (CLAUDE.md §15.2): during the trial and on
 * free use, the two plans with what they cost for all of the owner's
 * businesses and the modules each adds. Nothing for team members, viewers and
 * owners who already pay for a plan.
 */
export default function ModulesHomeCard({
  locale,
  initialData,
  className = '',
}: {
  locale: 'tr' | 'en';
  /** Server data (the home page loads it for owners), so the card does not pop in. */
  initialData?: ModuleOverview;
  className?: string;
}) {
  const { data } = useModuleOverview(locale, initialData);
  const basket = data?.basket;
  if (!data || !basket || basket.running) return null;
  const isTr = locale === 'tr';

  return (
    <section className={`bz-card p-5 sm:p-6 ${className}`} aria-labelledby="modules-home-title">
      <h2 id="modules-home-title" className="pn-card-title text-pn-ink">
        {data.isTrial ? (isTr ? 'Denemeden sonra' : 'After the trial') : isTr ? 'Paketler' : 'Plans'}
      </h2>
      <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">
        {basket.businesses > 1
          ? isTr
            ? `${basket.businesses} işletmeniz için aylık toplam, KDV dahil.`
            : `Monthly total for your ${basket.businesses} businesses, VAT included.`
          : isTr
            ? 'Aylık fiyat, KDV dahil.'
            : 'Monthly price, VAT included.'}
      </p>
      <ul className="pn-list mt-2">
        {basket.options.map((option, i) => {
          const smaller = basket.options[i - 1];
          const builds = !!smaller && smaller.modules.every((m) => option.modules.includes(m));
          const names = option.modules
            .filter((m) => !builds || !smaller.modules.includes(m))
            .map((m) => moduleCopy(m, locale).name)
            .join(', ');
          const total = basketSummary(basket, option.planId, 'monthly', locale).total;
          return (
            <li key={option.planId} className="border-t border-pn-line py-3 first:border-t-0">
              <p className="flex items-baseline justify-between gap-3 text-[15px] font-medium text-pn-ink">
                {option.planName}
                <span className="whitespace-nowrap">
                  {formatMoney(total, basket.currency, locale)}
                  {isTr ? '/ay' : '/mo'}
                </span>
              </p>
              <p className="mt-0.5 text-[13px] leading-[1.5] text-pn-muted">
                {builds ? (isTr ? `${smaller.planName} paketine ek olarak: ${names}` : `${smaller.planName}, plus: ${names}`) : names}
              </p>
            </li>
          );
        })}
      </ul>
      <Link href={`/${locale}/dashboard/modules`} className="bz-btn mt-3 w-full">
        {isTr ? 'Paketleri gör' : 'See plans'}
      </Link>
    </section>
  );
}
