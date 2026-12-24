'use client';

import { Badge } from '@/components/ui';
import { moduleName } from '@/lib/module-addon-copy';
import { billingAddonsCopy, type SummaryAddons } from './billing-addons';
import PreContractInfo from './PreContractInfo';

/**
 * "Ek modüller" card in the owner billing section (CLAUDE.md §15.2): the
 * modules an owner bought one by one before they went off sale, each with
 * "extend without it" (a new card payment for the rest). Team members see the
 * list only.
 */
export default function ModuleAddonsPanel({
  locale,
  addons,
  canPay,
}: {
  locale: 'tr' | 'en';
  addons: SummaryAddons;
  /** The viewer is the owner and no payment is overdue. */
  canPay: boolean;
}) {
  const copy = billingAddonsCopy(locale);
  if (addons.active.length === 0) return null;
  const showPayNotes = canPay && Object.keys(addons.removeHrefs).length > 0;

  return (
    <section aria-labelledby="billing-addons-title" className="bz-card p-5 sm:p-6">
      <h3 id="billing-addons-title" className="text-[15px] font-medium text-pn-ink">
        {copy.title}
      </h3>
      <p className="mt-1 text-[13px] leading-[1.5] text-pn-muted">{copy.lead}</p>

      <ul className="mt-4 space-y-2">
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
                    className="mt-0.5 inline-flex min-h-[32px] items-center text-[12px] text-pn-muted underline underline-offset-2 hover:text-pn-ink"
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

      {showPayNotes ? (
        <div className="mt-4 space-y-1.5">
          <p className="text-[12px] leading-[1.5] text-pn-muted">{copy.carry}</p>
          <PreContractInfo locale={locale} />
        </div>
      ) : null}
    </section>
  );
}
