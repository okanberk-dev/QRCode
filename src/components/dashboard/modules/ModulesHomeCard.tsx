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
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 pt-1">
          <h2 id="modules-home-title" className="pn-card-title text-pn-ink">
            {view.title}
          </h2>
          {view.sub && <p className="mt-1 text-[13px] leading-snug text-[#737373]">{view.sub}</p>}
        </div>
        {view.chip && (
          <span className="shrink-0 rounded-full bg-pn-accent-soft px-2.5 py-1 text-[12px] font-medium text-pn-ink">
            {view.chip}
          </span>
        )}
      </header>
      <ul className="pn-list mt-2">
        {view.rows.map(({ row, hint, action }) => (
          <li key={row.key} className="pn-list-row">
            <span className="pn-row-icon !bg-[#F1F1F1] max-sm:!bg-white" aria-hidden="true">{moduleIcon(row.key, 17)}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium leading-snug text-pn-ink">{row.name}</span>
              {hint && <span className="mt-0.5 block text-[13px] leading-snug text-[#737373]">{hint}</span>}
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
                <span className="shrink-0 text-[14px] font-medium text-pn-ink">{row.priceLabel}</span>
              )
            )}
          </li>
        ))}
      </ul>
      <Link href={modulesHref} className="bz-btn mt-3 w-full">
        {isTr ? 'Modülleri gör' : 'See modules'}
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

/**
 * Rows with "Franchise paketinde dahil" under the name: the first plan that
 * includes the module. When every row would say the same, the line tells the
 * owner nothing, so it is left out.
 */
function rowsWithHint(rows: ModuleOverviewRow[], isTr: boolean): HomeRow[] {
  const plans = rows.map((row) => row.includedIn[0] ?? null);
  const varies = new Set(plans).size > 1;
  return rows.map((row, i) => ({
    row,
    hint: varies && plans[i] ? (isTr ? `${plans[i]} paketinde dahil` : `Included in ${plans[i]}`) : null,
    action: null,
  }));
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
        ? 'Şimdi hepsi açık. Sonra istediğinizi tek tek, aylık ücretle kullanırsınız.'
        : 'All on now. Afterwards you keep the ones you want for a monthly fee each.',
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
      rows: rowsWithHint(rows, isTr),
    };
  }

  const locked = data.rows.filter((r) => r.status === 'locked' && r.priceLabel && !r.everyPlan);
  if (locked.length > 0) {
    return {
      title: isTr ? 'Ekleyebileceğiniz modüller' : 'Modules you can add',
      sub: isTr ? 'Aylık ücretle, bütün işletmelerinizde açılır.' : 'For a monthly fee, on for all your businesses.',
      chip: null,
      rows: rowsWithHint([...locked].sort(byPaidFirst).slice(0, 4), isTr),
    };
  }

  const available = data.rows.filter((r) => r.status === 'available' && r.cta?.kind === 'buy');
  if (available.length > 0) {
    return {
      title: isTr ? 'Ekleyebileceğiniz modüller' : 'Modules you can add',
      sub: isTr ? 'Aylık ücretle, bütün işletmelerinizde açılır.' : 'For a monthly fee, on for all your businesses.',
      chip: null,
      rows: available.slice(0, 3).map((row) => ({
        row,
        hint: row.priceLabel,
        // The module page shows the whole payment (package, extra businesses, other add-ons) before the checkout.
        action: { label: isTr ? 'Ekle' : 'Add', href: `/${locale}/dashboard/modules?add=${row.key}` },
      })),
    };
  }
  return null;
}
