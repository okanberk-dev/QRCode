'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useModuleOverview } from '@/components/dashboard/plan/useModuleOverview';
import type { ModuleOverview, ModuleOverviewRow } from '@/lib/module-overview';
import { isExternalCta, moduleIcon } from './module-ui';

/**
 * Owner home card about the paid modules (CLAUDE.md §5.2, §15.2):
 * - trial: which modules are paid after the trial and what they cost;
 * - free plan / ended period: choose a plan to turn them on;
 * - card-paid package: add-ons the owner can buy now.
 * Nothing for team members, viewers or a package that already has everything.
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
  const view = data ? homeView(data, locale) : null;
  if (!view) return null;
  const isTr = locale === 'tr';
  const modulesHref = `/${locale}/dashboard/modules`;

  return (
    <section className={`bz-card p-5 sm:p-6 ${className}`} aria-labelledby="modules-home-title">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="modules-home-title" className="pn-card-title text-pn-ink">
            {view.title}
          </h2>
          {view.sub && <p className="mt-1 text-[13px] text-[#9A9A9A]">{view.sub}</p>}
        </div>
        {view.chip && (
          <span className="shrink-0 rounded-full bg-pn-accent-soft px-2.5 py-1 text-[12px] font-medium text-pn-ink">
            {view.chip}
          </span>
        )}
      </header>
      <ul className="flex flex-col gap-2">
        {view.rows.map(({ row, hint, action }) => (
          <li key={row.key} className="pn-row min-h-[60px]">
            <span className="pn-row-icon">{moduleIcon(row.key, 17)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-medium text-pn-ink">{row.name}</span>
              {hint && <span className="block truncate text-[13px] text-[#9A9A9A]">{hint}</span>}
            </span>
            {action ? (
              isExternalCta(action.href) ? (
                <a href={action.href} rel="nofollow" className="bz-btn bz-btn-sm shrink-0">
                  {action.label}
                </a>
              ) : (
                <Link href={action.href} className="bz-btn bz-btn-sm shrink-0">
                  {action.label}
                </Link>
              )
            ) : (
              row.priceLabel && (
                <span className="shrink-0 text-[15px] font-medium tabular-nums text-pn-ink">{row.priceLabel}</span>
              )
            )}
          </li>
        ))}
      </ul>
      <Link href={modulesHref} className="bz-btn mt-4 w-full">
        {isTr ? 'Modülleri görün' : 'See modules'}
        <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

interface HomeRow {
  row: ModuleOverviewRow;
  hint: string | null;
  action: { label: string; href: string } | null;
}

interface HomeView {
  title: string;
  sub: string | null;
  chip: string | null;
  rows: HomeRow[];
}

/** "Büyüme paketinde dahil" — the first plan that includes the module. */
function includedHint(row: ModuleOverviewRow, isTr: boolean): string | null {
  const first = row.includedIn[0];
  if (!first) return null;
  return isTr ? `${first} paketinde dahil` : `Included in ${first}`;
}

/**
 * Paid modules first: the ones a cheaper plan does not include (the most
 * plans include → the least to pay), then catalogue order.
 */
function byPaidFirst(a: ModuleOverviewRow, b: ModuleOverviewRow): number {
  return a.includedIn.length - b.includedIn.length;
}

export function homeView(data: ModuleOverview, locale: 'tr' | 'en'): HomeView | null {
  if (data.role !== 'owner') return null;
  const isTr = locale === 'tr';

  if (data.isTrial) {
    const rows = data.rows
      .filter((r) => r.status === 'trial' && r.priceLabel && !r.everyPlan)
      .sort(byPaidFirst)
      .slice(0, 4);
    if (rows.length === 0) return null;
    const days = data.trialDaysLeft;
    return {
      title: isTr ? 'Deneme bitince modüller' : 'Modules after the trial',
      sub: isTr
        ? 'Denemede hepsi açık; sonra paketinizle ya da aylık ücretle kullanılır.'
        : 'All on during the trial; after it, with your plan or for a monthly fee.',
      chip:
        days == null
          ? null
          : days <= 0
            ? isTr
              ? 'Bugün bitiyor'
              : 'Ends today'
            : isTr
              ? `${days} gün kaldı`
              : `${days} ${days === 1 ? 'day' : 'days'} left`,
      rows: rows.map((row) => ({ row, hint: includedHint(row, isTr), action: null })),
    };
  }

  const locked = data.rows.filter((r) => r.status === 'locked' && r.priceLabel && !r.everyPlan);
  if (locked.length > 0) {
    return {
      title: isTr ? 'Modülleri açmak için paket seçin' : 'Choose a plan to turn modules on',
      sub: isTr ? 'Paketteki modüller tüm işletmelerinizde açılır.' : 'Plan modules turn on for all your businesses.',
      chip: null,
      rows: [...locked]
        .sort(byPaidFirst)
        .slice(0, 4)
        .map((row) => ({ row, hint: includedHint(row, isTr), action: null })),
    };
  }

  const available = data.rows.filter((r) => r.status === 'available' && r.cta?.kind === 'buy');
  if (available.length > 0) {
    return {
      title: isTr ? 'Paketinize ekleyebilecekleriniz' : 'Add to your plan',
      sub: isTr ? 'Ek modüller aylık ücretle tüm işletmelerinizde açılır.' : 'Add-ons turn on for all your businesses for a monthly fee.',
      chip: null,
      rows: available.slice(0, 3).map((row) => ({
        row,
        hint: row.priceLabel,
        action: { label: isTr ? 'Ekleyin' : 'Add', href: row.cta!.href },
      })),
    };
  }
  return null;
}
