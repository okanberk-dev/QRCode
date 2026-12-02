'use client';

import type { ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { Badge } from '@/components/ui';
import { formatMoney } from '@/lib/plan-offer';
import { moduleBody, moduleName } from '@/lib/module-addon-copy';
import { billingAddonsCopy, type SummaryAddons } from './billing-addons';

/**
 * "Ek modüller" card in the owner billing section (CLAUDE.md §5.2, §15.2):
 * the add-on modules the owner pays for (each with "extend without it") and
 * the ones they can add, priced in TL for the current cycle (what the card is
 * charged). Every link is a new card payment for package + extras + modules;
 * the note says the unused days carry over. Team members see the list only.
 */
export default function ModuleAddonsPanel({
  locale,
  addons,
  cycle,
  canPay,
  teamView = false,
  preInfo,
}: {
  locale: 'tr' | 'en';
  addons: SummaryAddons;
  /** Current billing cycle: the offer price is shown for it. */
  cycle: 'monthly' | 'yearly';
  /** The viewer is the owner and no payment is overdue. */
  canPay: boolean;
  /** The viewer is a team member (only the owner can pay). */
  teamView?: boolean;
  /** Pre-contract information line next to the pay links. */
  preInfo: ReactNode;
}) {
  const copy = billingAddonsCopy(locale);
  const offers = canPay ? addons.offers : [];
  if (addons.active.length === 0 && offers.length === 0) return null;
  const per = cycle === 'yearly' ? copy.perYear : copy.perMonth;
  const priceOf = (o: { monthlyTry: number; yearlyTry: number }) =>
    formatMoney(cycle === 'yearly' ? o.yearlyTry : o.monthlyTry, 'TRY', locale);
  const showPayNotes = canPay && (offers.length > 0 || Object.keys(addons.removeHrefs).length > 0);

  return (
    <section aria-labelledby="billing-addons-title" className="bz-card p-5 sm:p-6">
      <h3 id="billing-addons-title" className="text-[15px] font-medium text-pn-ink">
        {copy.title}
      </h3>
      <p className="mt-1 text-[13px] leading-[1.5] text-[#737373]">{copy.lead}</p>

      {addons.active.length > 0 ? (
        <div className="mt-4">
          <p className="text-[12px] font-medium text-[#737373]">{copy.activeTitle}</p>
          <ul className="mt-2 space-y-2">
            {addons.active.map((key) => {
              const removeHref = canPay ? addons.removeHrefs[key] : undefined;
              return (
                <li key={key} className="pn-row flex-wrap">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-pn-ink">{moduleName(key, locale)}</p>
                    {removeHref ? (
                      <a
                        href={removeHref}
                        rel="nofollow"
                        className="mt-0.5 inline-flex min-h-[32px] items-center text-[12px] text-[#525252] underline underline-offset-2 hover:text-pn-ink"
                      >
                        {copy.remove}
                      </a>
                    ) : null}
                  </div>
                  <Badge kind="ok">{copy.activeBadge}</Badge>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {offers.length > 0 ? (
        <div className="mt-4">
          <p className="text-[12px] font-medium text-[#737373]">{copy.offersTitle}</p>
          <ul className="mt-2 space-y-2">
            {offers.map((o) => {
              const name = moduleName(o.key, locale);
              const price = `${priceOf(o)}${per}`;
              return (
                <li key={o.key} className="pn-row flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-pn-ink">{name}</p>
                    <p className="mt-0.5 text-[12px] leading-[1.45] text-[#737373]">{moduleBody(o.key, locale)}</p>
                  </div>
                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-[14px] font-medium tabular-nums text-pn-ink">{price}</span>
                    <a
                      href={o.href}
                      rel="nofollow"
                      aria-label={copy.addAria(name, price)}
                      className="bz-btn-primary inline-flex items-center gap-1.5"
                    >
                      <Plus size={14} strokeWidth={2.25} aria-hidden />
                      {copy.add}
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {showPayNotes ? (
        <div className="mt-4 space-y-1.5">
          <p className="text-[12px] leading-[1.5] text-[#737373]">{copy.carry}</p>
          {preInfo}
        </div>
      ) : teamView ? (
        <p className="mt-4 text-[12px] leading-[1.5] text-[#737373]">{copy.teamNote}</p>
      ) : null}
    </section>
  );
}
