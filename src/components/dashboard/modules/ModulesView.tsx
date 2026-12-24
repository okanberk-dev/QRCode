'use client';

import Link from 'next/link';
import { ErrorState, PageHeader } from '@/components/ui';
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';
import { joinPlanNames } from '@/lib/plan-offer';
import PlanChoice from '@/components/dashboard/plan/PlanChoice';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import { accountState, type AccountAction } from './account-state';
import { MODULES_PAGE_WRAPPER, ModulesBodySkeleton } from './ModulesSkeleton';
import { activeInLine, isExternalCta, isUsable, statusWord } from './module-ui';

/**
 * Modüller — what the account has now, what each plan would open and what it
 * costs for all of the owner's businesses, then every module with its state
 * (CLAUDE.md §15.2). Owners who pay by card choose here; everyone else sees
 * where they stand and who to ask. Decisions and amounts come from
 * src/lib/module-overview.ts and src/lib/module-basket.ts; this only draws them.
 */
export default function ModulesView({
  locale,
  initialData,
  preselect,
}: {
  locale: 'tr' | 'en';
  initialData?: ModuleOverview;
  /** `?add=loyalty` — a module page sent the owner here: a plan with this module gets the main button. */
  preselect?: string;
}) {
  const isTr = locale === 'tr';
  const { data, isLoading, isError, isForbidden, refetch } = useModuleOverview(locale, initialData);

  return (
    <div className={MODULES_PAGE_WRAPPER}>
      <PageHeader title={isTr ? 'Modüller' : 'Modules'} />

      {data ? (
        <ModulesBody data={data} locale={locale} preselect={preselect} />
      ) : isForbidden ? (
        // A permission answer (e.g. an admin session without a workspace), not a connection problem.
        <p className="text-[14px] leading-[1.55] text-pn-muted">
          {isTr ? 'Modüller yalnız işletme hesabında görünür.' : 'Modules are shown only in a business account.'}
        </p>
      ) : isError ? (
        <ErrorState
          title={isTr ? 'Modüller yüklenemedi' : 'Could not load the modules'}
          body={isTr ? 'Bağlantınızı kontrol edip tekrar deneyin.' : 'Check your connection and try again.'}
          retryLabel={isTr ? 'Tekrar dene' : 'Try again'}
          onRetry={refetch}
        />
      ) : isLoading ? (
        <ModulesBodySkeleton />
      ) : null}
    </div>
  );
}

function ModulesBody({ data, locale, preselect }: { data: ModuleOverview; locale: 'tr' | 'en'; preselect?: string }) {
  const isTr = locale === 'tr';
  const state = accountState(data, locale);
  const intro = (
    <div className="max-w-[62ch]">
      <h2 className="text-[20px] font-medium leading-[1.3] tracking-[-0.01em] text-pn-ink">{state.title}</h2>
      <p className="mt-1 text-[14px] leading-[1.55] text-pn-muted">
        {state.body}
        {data.basket && state.action === 'billing' && (
          <>
            {' '}
            <Link href={billingHref(locale)} className="text-pn-ink underline underline-offset-4">
              {isTr ? 'Faturalamaya git' : 'Go to billing'}
            </Link>
          </>
        )}
      </p>
    </div>
  );

  return (
    <div className="space-y-8">
      <section aria-label={isTr ? 'Paketiniz' : 'Your plan'}>
        {data.basket ? (
          // A new payment changes the current plan: start again from it.
          <PlanChoice
            key={`${data.basket.currentPlanId}:${data.basket.cycle}`}
            basket={data.basket}
            locale={locale}
            wanted={preselect}
            intro={intro}
          />
        ) : (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between max-sm:items-start">
            {intro}
            {state.action && <StateAction action={state.action} locale={locale} />}
          </div>
        )}
      </section>

      <section className="bz-card p-5 sm:p-6" aria-labelledby="modules-list-title">
        <h2 id="modules-list-title" className="sr-only">
          {isTr ? 'Bütün modüller' : 'All modules'}
        </h2>
        <div className="space-y-7">
          {byPlan(data.rows, isTr).map((group) => (
            <div key={group.name}>
              {group.name && <h3 className="text-[13px] font-normal leading-5 text-pn-muted">{group.name}</h3>}
              <ul className="pn-list mt-1">
                {group.rows.map((row) => (
                  <ModuleRow key={row.key} row={row} isTr={isTr} quietTrial={data.isTrial} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/** One heading per set of plans, in the order of the plan cards above: in every plan, then in some, Google replies last. */
function byPlan(rows: readonly ModuleOverviewRow[], isTr: boolean): Array<{ name: string; rows: ModuleOverviewRow[] }> {
  const rank = (row: ModuleOverviewRow) => (row.key === 'googleReviews' ? 2 : row.everyPlan ? 0 : 1);
  const groups = new Map<string, ModuleOverviewRow[]>();
  for (const row of [...rows].sort((a, b) => rank(a) - rank(b))) {
    const name = plansOf(row, isTr);
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return [...groups].map(([name, list]) => ({ name, rows: list }));
}

const billingHref = (locale: 'tr' | 'en') => `/${locale}/dashboard/account?section=billing`;

function StateAction({ action, locale }: { action: AccountAction; locale: 'tr' | 'en' }) {
  const isTr = locale === 'tr';
  switch (action) {
    case 'billing':
      return (
        <Link href={billingHref(locale)} className="bz-btn-primary shrink-0">
          {isTr ? 'Faturalamaya git' : 'Go to billing'}
        </Link>
      );
    case 'meeting':
      return (
        <a href={`/${locale}${FRANCHISE_CONTACT_PATH}`} className="bz-btn-primary shrink-0">
          {isTr ? 'Görüşme planla' : 'Book a meeting'}
        </a>
      );
    case 'write':
      return (
        <a href={`mailto:${SUPPORT_EMAIL}`} className="bz-btn shrink-0">
          {isTr ? 'Bize yazın' : 'Write to us'}
        </a>
      );
  }
}

/** The plans that open the module. */
function plansOf(row: ModuleOverviewRow, isTr: boolean): string {
  if (row.everyPlan) return isTr ? 'Bütün paketlerde' : 'Every plan';
  return joinPlanNames(row.includedIn, isTr ? 'tr' : 'en');
}

/** What the state and the heading do not say already. */
function rowNote(row: ModuleOverviewRow, isTr: boolean): string | null {
  const price = row.priceLabel ? (isTr ? `Ayrı ödüyorsunuz, ${row.priceLabel}.` : `Paid on its own, ${row.priceLabel}.`) : null;
  if (row.status === 'trial' || row.status === 'locked' || row.status === 'not_sold') return price;
  if (row.status !== 'active') return [price, row.note].filter(Boolean).join(' ') || null;
  const where = row.activeIn && row.activeIn.on < row.activeIn.total ? activeInLine(row, isTr) : null;
  return [price, where && `${where}.`, row.note].filter(Boolean).join(' ') || null;
}

function ModuleRow({ row, isTr, quietTrial }: { row: ModuleOverviewRow; isTr: boolean; quietTrial: boolean }) {
  // During the trial the line over the plans says that everything is on; a word on every row repeats it.
  const state = quietTrial && row.status === 'trial' ? null : statusWord(row.status, isTr);
  const note = rowNote(row, isTr);
  const open = isUsable(row.status) && !!row.pageHref;
  const name = 'text-[15px] font-medium leading-snug text-pn-ink';

  return (
    <li className="py-3 last:pb-0">
      <div className="flex items-baseline justify-between gap-4">
        {open ? (
          <Link
            href={row.pageHref!}
            className={`${name} relative min-w-0 underline-offset-4 before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] hover:underline`}
          >
            {row.name}
          </Link>
        ) : (
          <span className={`${name} min-w-0`}>{row.name}</span>
        )}
        {state && <span className={`shrink-0 text-[13px] leading-5 ${state.tone}`}>{state.label}</span>}
      </div>
      <p className="mt-0.5 max-w-[72ch] text-[13px] leading-[1.5] text-pn-muted">{row.description}</p>
      {(note || row.cta) && (
        <p className="mt-0.5 max-w-[72ch] text-[13px] leading-[1.5] text-pn-muted">
          {note}
          {row.cta && (
            <>
              {note && ' '}
              {isExternalCta(row.cta.href) ? (
                <a href={row.cta.href} rel="nofollow" className="text-pn-ink underline underline-offset-4">
                  {row.cta.label}
                </a>
              ) : (
                <Link href={row.cta.href} className="text-pn-ink underline underline-offset-4">
                  {row.cta.label}
                </Link>
              )}
            </>
          )}
        </p>
      )}
    </li>
  );
}
