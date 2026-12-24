'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge, ErrorState, PageHeader } from '@/components/ui';
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import { SUPPORT_EMAIL } from '@/lib/company-constants';
import { FRANCHISE_CONTACT_PATH } from '@/lib/plan-catalog';
import { joinPlanNames } from '@/lib/plan-offer';
import PlanChoice from '@/components/dashboard/plan/PlanChoice';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import { accountState, type AccountAction } from './account-state';
import { MODULES_PAGE_WRAPPER, MODULE_COLUMNS, ModulesBodySkeleton } from './ModulesSkeleton';
import { activeInLine, isExternalCta, isUsable, moduleIcon, statusBadge } from './module-ui';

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
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            {intro}
            {state.action && <StateAction action={state.action} locale={locale} />}
          </div>
        )}
      </section>

      <section className="bz-card p-5 sm:p-6" aria-labelledby="modules-list-title">
        <h2 id="modules-list-title" className="sr-only">
          {isTr ? 'Bütün modüller' : 'All modules'}
        </h2>
        <div className={`hidden pb-1 text-[13px] text-pn-muted lg:grid ${MODULE_COLUMNS}`} aria-hidden="true">
          <span>{isTr ? 'Modül' : 'Module'}</span>
          <span>{isTr ? 'Şu an' : 'Now'}</span>
          <span>{isTr ? 'Hangi pakette' : 'In which plan'}</span>
        </div>
        <ul className="pn-list">
          {inPlanOrder(data.rows).map((row) => (
            <ModuleRow key={row.key} row={row} isTr={isTr} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The order of the plan cards above: in every plan, then in some, Google replies last. */
function inPlanOrder(rows: readonly ModuleOverviewRow[]): ModuleOverviewRow[] {
  const rank = (row: ModuleOverviewRow) => (row.key === 'googleReviews' ? 2 : row.everyPlan ? 0 : 1);
  return [...rows].sort((a, b) => rank(a) - rank(b));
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

/** The plans that open the module, or the price of one the owner still pays for on its own. */
function planCell(row: ModuleOverviewRow, isTr: boolean): string {
  if (row.priceLabel) return isTr ? `Ayrı ödüyorsunuz, ${row.priceLabel}` : `Paid on its own, ${row.priceLabel}`;
  if (row.everyPlan) return isTr ? 'Bütün paketlerde' : 'Every plan';
  return joinPlanNames(row.includedIn, isTr ? 'tr' : 'en');
}

/** What the state and the plan column do not say already. */
function rowNote(row: ModuleOverviewRow, isTr: boolean): string | null {
  if (row.status === 'trial' || row.status === 'locked' || row.status === 'not_sold') return null;
  if (row.status !== 'active') return row.note;
  const where = row.activeIn && row.activeIn.on < row.activeIn.total ? activeInLine(row, isTr) : null;
  return [where && `${where}.`, row.note].filter(Boolean).join(' ') || null;
}

function ModuleRow({ row, isTr }: { row: ModuleOverviewRow; isTr: boolean }) {
  const chip = statusBadge(row.status, isTr);
  const note = rowNote(row, isTr);
  const open = isUsable(row.status) && !!row.pageHref;
  const plans = planCell(row, isTr);

  const lead: ReactNode = (
    <>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-canvas text-pn-ink max-sm:bg-white">
        {moduleIcon(row.key)}
      </span>
      <span className="min-w-0">
        <span
          className={`block text-[15px] font-medium leading-snug text-pn-ink ${open ? 'underline-offset-4 group-hover:underline' : ''}`}
        >
          {row.name}
        </span>
        <span className="mt-0.5 block text-[13px] leading-[1.5] text-pn-muted">{row.description}</span>
      </span>
    </>
  );

  return (
    <li className={`border-t border-pn-line py-3.5 first:border-t-0 lg:grid lg:items-center lg:first:border-t ${MODULE_COLUMNS}`}>
      <div className="min-w-0">
        {open ? (
          <Link href={row.pageHref!} className="group flex items-center gap-3.5">
            {lead}
          </Link>
        ) : (
          <div className="flex items-center gap-3.5">{lead}</div>
        )}
        {(note || row.cta) && (
          <p className="mt-1.5 pl-[54px] text-[13px] leading-[1.5] text-pn-muted">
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
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[54px] lg:contents">
        <span>
          <Badge kind={chip.kind}>{chip.label}</Badge>
        </span>
        <span className="text-[13px] leading-[1.45] text-pn-muted">{plans}</span>
      </div>
    </li>
  );
}
