'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { Badge, ErrorState, PageHeader } from '@/components/ui';
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import type { BasketCycle } from '@/lib/module-basket';
import { isPlanModuleKey, type PlanModuleKey } from '@/lib/plan-modules-catalog';
import { formatMoney } from '@/lib/plan-offer';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import { ModuleBasketBar, ModuleBasketCard } from './ModuleBasketCard';
import { MODULES_COLUMNS, MODULES_PAGE_WRAPPER, ModulesBodySkeleton } from './ModulesSkeleton';
import { activeInLine, isExternalCta, isUsable, moduleIcon, statusBadge } from './module-ui';

/**
 * Modüller — every plan module in one list, and next to it what the picked
 * ones cost together (CLAUDE.md §5.2, §15.2). An owner who can pay by card
 * picks modules and pays once; everyone else sees the same list with its
 * statuses. Decisions and amounts come from src/lib/module-overview.ts and
 * src/lib/module-basket.ts; this only draws them.
 */
export default function ModulesView({
  locale,
  initialData,
  preselect,
}: {
  locale: 'tr' | 'en';
  initialData?: ModuleOverview;
  /** `?add=loyalty` — a module page sent the owner here to add this one. */
  preselect?: string;
}) {
  const isTr = locale === 'tr';
  const { data, isLoading, isError, isForbidden, refetch } = useModuleOverview(locale, initialData);

  return (
    <div className={MODULES_PAGE_WRAPPER}>
      <PageHeader title={isTr ? 'Modüller' : 'Modules'} />

      {data ? (
        // A new payment changes what is held: start again from it.
        <ModulesBody
          key={`${data.basket?.planId}:${data.basket?.held.join(',')}:${data.basket?.cycle}`}
          data={data}
          locale={locale}
          preselect={preselect}
        />
      ) : isForbidden ? (
        // A permission answer (e.g. an admin session without a workspace), not a connection problem.
        <p className="text-[14px] leading-[1.55] text-[#737373]">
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
  const basket = data.basket ?? null;
  const summaryRef = useRef<HTMLDivElement>(null);
  const [cycle, setCycle] = useState<BasketCycle>(basket?.cycle ?? 'monthly');
  const [picked, setPicked] = useState<PlanModuleKey[]>(() => {
    if (!basket) return [];
    const asked =
      isPlanModuleKey(preselect) && basket.items.some((i) => i.key === preselect) && !basket.held.includes(preselect)
        ? [preselect]
        : [];
    return [...basket.held, ...asked];
  });
  const toggle = (key: PlanModuleKey) =>
    setPicked((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));

  const intro = listIntro(data, locale);
  const itemFor = (key: PlanModuleKey) => basket?.items.find((i) => i.key === key);
  // What can be picked comes first, then what comes with any pick; a module
  // that cannot be bought here (Google replies) closes the list.
  const rank = (row: ModuleOverviewRow) => (itemFor(row.key) ? 0 : row.membership ? 1 : 2);
  const rows = [...data.rows].sort((a, b) => rank(a) - rank(b));

  return (
    <>
      <div className={MODULES_COLUMNS}>
        <section className="bz-card p-5 sm:p-6" aria-labelledby="modules-list-title">
          <h2 id="modules-list-title" className="pn-card-title text-pn-ink">
            {intro.title}
          </h2>
          <p className="mt-1 max-w-[64ch] text-[14px] leading-[1.55] text-[#737373]">{intro.body}</p>
          <ul className="pn-list mt-3">
            {rows.map((row) => {
              const item = itemFor(row.key);
              return (
                <ModuleRow
                  key={row.key}
                  row={row}
                  isTr={isTr}
                  price={
                    item
                      ? `${formatMoney(item.monthly, basket!.currency, locale)}${isTr ? '/ay' : '/mo'}`
                      : row.membership && basket
                        ? membershipPrice(picked.length > 0, isTr)
                        : rowPrice(row, isTr)
                  }
                  picked={item ? picked.includes(row.key) : undefined}
                  onToggle={() => toggle(row.key)}
                />
              );
            })}
          </ul>
          <p className="mt-3 border-t border-pn-line pt-4 text-[13px] leading-[1.55] text-[#737373]">
            {isTr ? 'Fiyatlara KDV dahildir. ' : 'Card payments are charged in Turkish lira, VAT included. '}
            <Link href={`/${locale}/pricing`} className="font-medium text-pn-ink underline underline-offset-4">
              {isTr ? 'Paketleri karşılaştırın' : 'Compare plans'}
            </Link>
          </p>
        </section>

        <div ref={summaryRef} className="self-start lg:sticky lg:top-4">
          {basket ? (
            <ModuleBasketCard
              basket={basket}
              picked={picked}
              cycle={cycle}
              locale={locale}
              businesses={(basket.included ?? 1) + basket.extra}
              onCycle={setCycle}
            />
          ) : (
            <PlanCard data={data} locale={locale} />
          )}
        </div>
      </div>
      {basket && (
        <ModuleBasketBar basket={basket} picked={picked} cycle={cycle} locale={locale} summaryRef={summaryRef} />
      )}
    </>
  );
}

/** What the list is about, for where the account stands. */
function listIntro(data: ModuleOverview, locale: 'tr' | 'en'): { title: string; body: string } {
  const isTr = locale === 'tr';
  const canPick = !!data.basket;

  if (data.isTrial) {
    const days = data.trialDaysLeft;
    const title =
      days == null
        ? isTr
          ? 'Deneme sürenizdesiniz'
          : 'You are on the free trial'
        : days <= 0
          ? isTr
            ? 'Deneme süreniz bugün bitiyor'
            : 'Your trial ends today'
          : isTr
            ? `Deneme süreniz ${days} gün daha`
            : `${days} ${days === 1 ? 'day' : 'days'} left in your trial`;
    const open = isTr ? 'Google yanıtları dışında hepsi şu an açık.' : 'Everything except Google replies is on right now.';
    const next = canPick
      ? isTr
        ? 'Denemeden sonra da kullanmak istediklerinizi seçin.'
        : 'Pick the ones you want to keep after the trial.'
      : isTr
        ? 'Deneme bitince paketinizdeki ve ek aldığınız modüller açık kalır.'
        : 'After the trial the modules in your plan and your add-ons stay on.';
    return { title, body: `${open} ${next}` };
  }

  if (canPick) {
    const held = data.basket!.held.length;
    return {
      title: data.basket!.running
        ? isTr
          ? `Paketiniz: ${data.basket!.planName}`
          : `Your plan: ${data.basket!.planName}`
        : isTr
          ? 'Modül ekleyin'
          : 'Add modules',
      body: data.basket!.running
        ? isTr
          ? `${held > 0 ? `${held} modülün ücretini ödüyorsunuz. ` : ''}Eklemek ya da çıkarmak için seçin; değişiklik bütün işletmelerinizde geçerli olur.`
          : `${held > 0 ? `You pay for ${held} ${held === 1 ? 'module' : 'modules'}. ` : ''}Pick to add or drop; the change applies to all your businesses.`
        : isTr
          ? 'Seçtiğiniz modüller bütün işletmelerinizde açılır.'
          : 'The modules you pick turn on for all your businesses.',
    };
  }

  return {
    title: data.planName ? (isTr ? `Paketiniz: ${data.planName}` : `Your plan: ${data.planName}`) : isTr ? 'Modüller' : 'Modules',
    body: isTr
      ? 'Açık olan modüller bütün işletmelerinizde kullanılır.'
      : 'Modules that are on can be used in all your businesses.',
  };
}

/** A module that comes with every paid membership: free as soon as one other module is picked. */
function membershipPrice(withPick: boolean, isTr: boolean): string {
  if (withPick) return isTr ? 'Dahil' : 'Included';
  return isTr ? 'Her modülle birlikte' : 'With any module';
}

/** Price or place of a module that is not picked here. */
function rowPrice(row: ModuleOverviewRow, isTr: boolean): string | null {
  const source = row.status === 'switched_off' ? row.offFrom : row.status;
  if (source === 'included') return isTr ? 'Paketinizde' : 'In your plan';
  if (source === 'active') return null;
  if (source === 'access_gated') return null;
  return row.priceLabel;
}

function ModuleRow({
  row,
  isTr,
  price,
  picked,
  onToggle,
}: {
  row: ModuleOverviewRow;
  isTr: boolean;
  price: string | null;
  /** Undefined when the row cannot be picked. */
  picked: boolean | undefined;
  onToggle: () => void;
}) {
  const selectable = picked !== undefined;
  const chip = rowChip(row, isTr, selectable);
  const note = rowNote(row, isTr, selectable);
  // A membership module's button leads to this very page.
  const cta = selectable || (row.membership && row.cta?.kind === 'plans') ? null : row.cta;
  const open = isUsable(row.status) && !!row.pageHref;

  const lead = (
    <>
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pn-canvas text-pn-ink max-sm:bg-white">
        {moduleIcon(row.key)}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span
            className={`text-[15px] font-medium leading-snug text-pn-ink ${open ? 'underline-offset-4 group-hover:underline' : ''}`}
          >
            {row.name}
          </span>
          {chip && <Badge kind={chip.kind}>{chip.label}</Badge>}
        </span>
        <span className="mt-0.5 block text-[13px] leading-[1.5] text-[#737373]">{row.description}</span>
        {note && <span className="mt-1 block text-[13px] leading-[1.5] text-[#525252]">{note}</span>}
      </span>
    </>
  );

  return (
    <li className="pn-list-row flex-wrap gap-y-3 sm:flex-nowrap">
      {open ? (
        <Link href={row.pageHref!} className="group flex min-w-0 basis-full items-center gap-3.5 sm:flex-1 sm:basis-0">
          {lead}
        </Link>
      ) : (
        <div className="flex min-w-0 basis-full items-center gap-3.5 sm:flex-1 sm:basis-0">{lead}</div>
      )}

      {(price || selectable || cta) && (
        <div className="flex w-full items-center justify-between gap-4 pl-[54px] sm:w-auto sm:justify-end sm:pl-0">
          {price ? <span className="whitespace-nowrap text-[14px] font-medium text-pn-ink">{price}</span> : <span />}
          {selectable ? (
            <button
              type="button"
              aria-pressed={picked}
              aria-label={isTr ? `${row.name} modülünü seç` : `Pick ${row.name}`}
              onClick={onToggle}
              className={`inline-flex min-h-11 w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-full text-[14px] font-medium transition-[background-color,color,transform] duration-200 active:scale-[.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pn-ink ${
                picked
                  ? 'bg-pn-accent text-white hover:bg-pn-accent-hover'
                  : 'bg-pn-canvas text-pn-ink hover:bg-[#EDEDED] max-sm:bg-white'
              }`}
            >
              {picked && <Check size={16} strokeWidth={2.5} aria-hidden="true" className="text-pn-olive" />}
              {picked ? (isTr ? 'Seçildi' : 'Picked') : isTr ? 'Seç' : 'Pick'}
            </button>
          ) : (
            cta &&
            (isExternalCta(cta.href) ? (
              <a href={cta.href} rel="nofollow" className="bz-btn bz-btn-sm shrink-0">
                {cta.label}
              </a>
            ) : (
              <Link href={cta.href} className="bz-btn bz-btn-sm shrink-0">
                {cta.label}
              </Link>
            ))
          )}
        </div>
      )}
    </li>
  );
}

/**
 * A chip only for a row that differs from the rest: on a trial all of them
 * are on, so "Denemede açık" on every row would say nothing.
 */
function rowChip(row: ModuleOverviewRow, isTr: boolean, selectable: boolean) {
  if (selectable) return row.status === 'active' || row.status === 'switched_off' ? statusBadge(row.status, isTr) : null;
  if (row.status === 'trial' || row.status === 'included') return null;
  return statusBadge(row.status, isTr);
}

/** Rows that can be picked explain themselves in the summary; the note is for the exceptions. */
function rowNote(row: ModuleOverviewRow, isTr: boolean, selectable: boolean): string | null {
  if (row.status === 'active') {
    const where = activeInLine(row, isTr)?.replace(/\.$/, '');
    return [where, row.note].filter(Boolean).join('. ') || null;
  }
  if (selectable && row.status !== 'switched_off') return null;
  return row.note;
}

/** Without a basket: the package, and who manages it. */
function PlanCard({ data, locale }: { data: ModuleOverview; locale: 'tr' | 'en' }) {
  const isTr = locale === 'tr';
  const owner = data.role === 'owner';
  const title = data.planName
    ? isTr
      ? `${data.planName} paketi`
      : `${data.planName} plan`
    : isTr
      ? 'Paketiniz'
      : 'Your plan';
  const body = owner
    ? isTr
      ? 'Ödeme, fatura ve paket değişikliği Faturalama bölümünde.'
      : 'Payments, invoices and plan changes are under Billing.'
    : isTr
      ? 'Paketi ve modülleri işletme sahibi yönetir.'
      : 'The business owner manages the plan and modules.';
  return (
    <section className="bz-card p-5 sm:p-6" aria-labelledby="modules-plan-title">
      <h2 id="modules-plan-title" className="pn-card-title text-pn-ink">
        {title}
      </h2>
      <p className="mt-1 text-[14px] leading-[1.55] text-[#737373]">{body}</p>
      {owner && (
        <Link href={`/${locale}/dashboard/account?section=billing`} className="bz-btn mt-4 w-full">
          {isTr ? 'Faturalama' : 'Billing'}
        </Link>
      )}
    </section>
  );
}
