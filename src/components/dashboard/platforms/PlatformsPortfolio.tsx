'use client';

// "Tüm işletmeler" view of /dashboard/platforms (§49) — one row per
// business, one column per review platform. Each cell is a link to that
// business's platform page, so a franchise owner can find and fix every
// broken or missing link without switching businesses one by one.
//
// A business opens its own list. "Tümünü kontrol et" checks the links of every business, one business after
// the other (the per-business retest endpoint is rate limited per business).

import { useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { Segmented } from '@/components/ui/Segmented';
import { buildPlatformPortfolio } from '@/lib/platform-portfolio';
import type { LatestCheckLite, PlatformLinkRow } from '@/lib/platform-link-status';
import { PlatformLogo } from './PlatformLogo';
import { PlatformStateIcon, platformStateLabel } from './PlatformStatusPill';
import { platformPageHref } from './platform-href';

// Only what needs a look is coloured; the icon and the spoken label say the
// state too (WCAG 1.4.1).
const CELL_TONE: Record<string, string> = {
  connected: 'text-pn-ink hover:bg-pn-canvas',
  issue: 'text-pn-negative bg-pn-negative-soft',
  missing: 'text-pn-muted hover:bg-pn-canvas hover:text-pn-ink',
  off: 'text-pn-muted hover:bg-pn-canvas',
  locked: 'text-pn-muted',
};

function summaryText(summary: { connected: number; issue: number }, isTr: boolean): string {
  const { connected, issue } = summary;
  if (isTr) return [connected || !issue ? `${connected} bağlı` : '', issue ? `${issue} açılmıyor` : ''].filter(Boolean).join(', ');
  return [connected || !issue ? `${connected} connected` : '', issue ? `${issue} not opening` : ''].filter(Boolean).join(', ');
}

interface RetestResult {
  provider: string;
  ok: boolean;
  statusCode?: number | null;
  error?: string | null;
  checkedAt?: string;
}

interface PlatformsPortfolioProps<T extends PlatformLinkRow & { id: string; name: string }> {
  title: string;
  locale: 'tr' | 'en';
  businesses: readonly T[];
  checksById: Record<string, Record<string, LatestCheckLite>>;
  onOpenBusiness: (id: string) => void;
  onChecks: (restaurantId: string, checks: Record<string, LatestCheckLite>) => void;
  /** The page's own switch (this business / all), left of the filter. */
  toolbarStart?: ReactNode;
  /** Paused businesses left out of the matrix (the business switcher cannot
   *  open them). Shown as one line so the count matches İşletmeler. */
  hiddenPausedCount?: number;
}

export function PlatformsPortfolio<T extends PlatformLinkRow & { id: string; name: string }>({
  title,
  locale,
  businesses,
  checksById,
  onOpenBusiness,
  onChecks,
  toolbarStart,
  hiddenPausedCount = 0,
}: PlatformsPortfolioProps<T>) {
  const isTr = locale === 'tr';
  const [onlyWork, setOnlyWork] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const matrix = useMemo(() => buildPlatformPortfolio(businesses, checksById), [businesses, checksById]);
  // What needs a look stands first.
  const rows = [...matrix.rows].sort((a, b) => Number(b.needsWork) - Number(a.needsWork)).filter((row) => !onlyWork || row.needsWork);
  const needsWork = matrix.rows.filter((row) => row.needsWork).length;

  const checkAll = async () => {
    if (running) return;
    setRunning(true);
    let ok = 0;
    let failed = 0;
    let skipped = 0;
    for (let index = 0; index < matrix.rows.length; index += 1) {
      const row = matrix.rows[index];
      const testable = Object.values(row.cells).some((cell) => cell && (cell.state === 'connected' || cell.state === 'issue'));
      if (!testable) continue;
      setProgress(
        isTr
          ? `${row.name} kontrol ediliyor (${index + 1}/${matrix.rows.length})`
          : `Checking ${row.name} (${index + 1}/${matrix.rows.length})`,
      );
      try {
        const response = await fetch(`/api/restaurants/${row.id}/integrations/retest?locale=${locale}`, { method: 'POST' });
        if (!response.ok) {
          skipped += 1;
          continue;
        }
        const data = await response.json().catch(() => null);
        const results: RetestResult[] = Array.isArray(data?.results) ? data.results : [];
        const next: Record<string, LatestCheckLite> = { ...(checksById[row.id] ?? {}) };
        for (const result of results) {
          next[result.provider] = {
            ok: Boolean(result.ok),
            checkedAt: result.checkedAt ?? new Date().toISOString(),
            error: result.error ?? null,
            statusCode: typeof result.statusCode === 'number' ? result.statusCode : null,
          };
          if (result.ok) ok += 1;
          else failed += 1;
        }
        onChecks(row.id, next);
      } catch {
        skipped += 1;
      }
    }
    setProgress(
      isTr
        ? `${ok + failed} bağlantı kontrol edildi: ${ok} çalışıyor, ${failed} açılmadı.${skipped ? ` ${skipped} işletme atlandı, biraz sonra yeniden deneyin.` : ''}`
        : `${ok + failed} links checked: ${ok} working, ${failed} did not open.${skipped ? ` ${skipped} ${skipped === 1 ? 'business was' : 'businesses were'} skipped, try again later.` : ''}`,
    );
    setRunning(false);
  };

  const state =
    needsWork > 0
      ? isTr
        ? `${matrix.rows.length} işletmeden ${needsWork} tanesinin bağlantılarına bakın.`
        : `${needsWork} of ${matrix.rows.length} businesses need a look.`
      : isTr
        ? 'Bütün işletmelerinizin yorum sayfaları açılıyor.'
        : 'The review pages of every business open.';
  const paused =
    hiddenPausedCount > 0
      ? isTr
        ? `${hiddenPausedCount} devre dışı işletme burada gösterilmez.`
        : `${hiddenPausedCount} disabled ${hiddenPausedCount === 1 ? 'business is' : 'businesses are'} not shown here.`
      : null;
  const emptyText = isTr ? 'Düzeltilecek bağlantı yok.' : 'Nothing to fix.';

  return (
    <>
      <PageHeader
        title={title}
        subtitle={state}
        more={[
          {
            id: 'check',
            label: isTr ? 'Tümünü kontrol et' : 'Check all',
            icon: RefreshCw,
            onSelect: () => void checkAll(),
            busy: running,
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {toolbarStart}
        {(needsWork > 0 || onlyWork) && needsWork < matrix.rows.length && (
          <Segmented<'all' | 'fix'>
            items={[
              { id: 'all', label: isTr ? 'Hepsi' : 'All' },
              { id: 'fix', label: isTr ? 'Düzeltilecekler' : 'To fix', count: needsWork },
            ]}
            value={onlyWork ? 'fix' : 'all'}
            onChange={(id) => setOnlyWork(id === 'fix')}
            ariaLabel={isTr ? 'Gösterilenler' : 'Shown'}
            className="max-md:hidden"
          />
        )}
      </div>

      <p role="status" aria-live="polite" className="text-[14px] text-pn-ink empty:hidden">
        {progress}
      </p>

      <section aria-label={isTr ? 'Tüm işletmeler' : 'All businesses'} className="bz-card overflow-hidden p-5 sm:p-6">
        {/* Wide screens: matrix. `relative`: the sr-only header label is
            absolutely positioned; without a positioned wrapper it escaped the
            scroll box and widened the page. */}
        <div className="relative -mx-5 hidden overflow-x-auto sm:-mx-6 md:block">
          <table className="bz-table min-w-[560px]">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-[1] bg-white !pl-5 align-bottom sm:!pl-6">
                  {isTr ? 'İşletme' : 'Business'}
                </th>
                {matrix.columns.map((platform) => (
                  <th key={platform.slug} scope="col" className="!px-1.5 text-center align-bottom last:!pr-5">
                    <span className="mx-auto flex w-[76px] flex-col items-center gap-2 whitespace-normal text-balance text-[13px] font-normal leading-[1.25]">
                      <PlatformLogo platform={platform} size={28} />
                      <span className="flex min-h-[33px] items-center">{platform.name}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={matrix.columns.length + 1} className="py-10 text-center text-[14px] text-pn-muted">
                    {emptyText}
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-[1] max-w-[240px] bg-white !py-3 !pl-5 text-left font-normal transition-colors group-last:border-b-0 group-hover:bg-pn-canvas sm:!pl-6"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenBusiness(row.id)}
                        className="block max-w-full rounded-[8px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent"
                      >
                        <span className="block truncate text-[15px] font-medium text-pn-ink hover:underline hover:underline-offset-4">{row.name}</span>
                        <span className={`mt-0.5 block text-[13px] ${row.summary.issue ? 'text-pn-negative' : 'text-pn-muted'}`}>
                          {summaryText(row.summary, isTr)}
                        </span>
                      </button>
                    </th>
                    {matrix.columns.map((platform) => {
                      const cell = row.cells[platform.slug];
                      if (!cell) {
                        return <td key={platform.slug} aria-label={isTr ? 'Sektör için önerilmiyor' : 'Not typical for the sector'} />;
                      }
                      const label = `${row.name}, ${platform.name}: ${platformStateLabel(cell.state, locale)}`;
                      return (
                        <td key={platform.slug} className="!px-1.5 text-center last:!pr-5">
                          {cell.state === 'locked' ? (
                            <span
                              title={label}
                              aria-label={label}
                              role="img"
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-full ${CELL_TONE.locked}`}
                            >
                              <PlatformStateIcon state={cell.state} size={16} />
                            </span>
                          ) : (
                            <Link
                              href={platformPageHref(locale, platform.slug, row.id)}
                              prefetch={false}
                              title={label}
                              aria-label={label}
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pn-accent focus-visible:ring-offset-2 ${CELL_TONE[cell.state]}`}
                            >
                              <PlatformStateIcon state={cell.state} size={16} />
                            </Link>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Phones: one row per business; a tap opens its own list, where the
            broken pages stand first. */}
        <ul role="list" className="pn-list -my-2 md:hidden">
          {rows.length === 0 ? (
            <li className="py-8 text-center text-[14px] text-pn-muted">{emptyText}</li>
          ) : (
            rows.map((row) => {
              const broken = matrix.columns
                .filter((platform) => row.cells[platform.slug]?.state === 'issue')
                .map((platform) => platform.name);
              return (
                <li key={row.id}>
                  <button type="button" onClick={() => onOpenBusiness(row.id)} className="pn-list-row w-[calc(100%+24px)] text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium text-pn-ink">{row.name}</span>
                      <span className={`mt-0.5 block truncate text-[13px] ${broken.length ? 'text-pn-negative' : 'text-pn-muted'}`}>
                        {broken.length
                          ? isTr
                            ? `Açılmıyor: ${broken.join(', ')}`
                            : `Not opening: ${broken.join(', ')}`
                          : row.summary.connected
                            ? isTr
                              ? 'Hepsi açılıyor'
                              : 'All open'
                            : isTr
                              ? 'Yorum sayfası bağlı değil'
                              : 'No review page connected'}
                      </span>
                    </span>
                    <span className="shrink-0 text-[14px] text-pn-ink">
                      {isTr ? `${row.summary.connected + row.summary.issue} bağlı` : `${row.summary.connected + row.summary.issue} connected`}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <ul
          className="mt-4 hidden flex-wrap gap-x-5 gap-y-2 text-[13px] text-pn-muted md:flex"
          aria-label={isTr ? 'Simgeler' : 'Legend'}
        >
          {(['connected', 'issue', 'missing', 'off'] as const).map((state) => (
            <li key={state} className="inline-flex items-center gap-1.5">
              <span className={state === 'issue' ? 'text-pn-negative' : 'text-pn-ink'}>
                <PlatformStateIcon state={state} size={14} />
              </span>
              {platformStateLabel(state, locale)}
            </li>
          ))}
        </ul>
        {paused && <p className="mt-3 text-[13px] text-pn-muted">{paused}</p>}
      </section>
    </>
  );
}

export default PlatformsPortfolio;
