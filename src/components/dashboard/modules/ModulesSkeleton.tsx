import { SkBox, SkPageHeader } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Modüller page skeleton: the page's own wrapper, header, the module list and
 * the summary next to it. Used by loading.tsx and by the client while it
 * fetches (admin sessions), so the two look the same (CLS = 0, CLAUDE.md §40.10).
 */
export const MODULES_PAGE_WRAPPER = 'mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4';
export const MODULES_COLUMNS = 'grid grid-cols-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_360px]';

export function ModulesBodySkeleton() {
  return (
    <div className={MODULES_COLUMNS} aria-hidden="true">
      <div className="bz-card p-5 sm:p-6">
        <SkBox className="h-6 w-56 max-w-full" />
        <SkBox className="mt-2 h-4 w-full max-w-md" />
        <ul className="pn-list mt-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <li key={i} className="pn-list-row flex-wrap gap-y-3 sm:flex-nowrap">
              <div className="flex min-w-0 basis-full items-center gap-3.5 sm:flex-1 sm:basis-0">
                <SkBox className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <SkBox className="h-4 w-40 max-w-full" />
                  <SkBox className="h-3.5 w-full max-w-sm" />
                </div>
              </div>
              <div className="flex w-full items-center justify-between gap-4 pl-[54px] sm:w-auto sm:justify-end sm:pl-0">
                <SkBox className="h-4 w-14" />
                <SkBox className="h-11 w-[116px] rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="bz-card self-start p-5 sm:p-6">
        <SkBox className="h-6 w-36" />
        <SkBox className="mt-4 h-12 w-full rounded-full" />
        <SkBox className="mt-5 h-4 w-full" />
        <SkBox className="mt-2 h-4 w-3/4" />
      </div>
    </div>
  );
}

export function ModulesPageSkeleton() {
  return (
    <div className={MODULES_PAGE_WRAPPER}>
      <SkPageHeader withDescription={false} titleWidth="w-40" />
      <ModulesBodySkeleton />
    </div>
  );
}
