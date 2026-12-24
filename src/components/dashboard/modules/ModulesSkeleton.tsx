import { SkBox, SkPageHeader } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Modüller page skeleton: the page's own wrapper, header, the two plans and
 * the module list. Used by loading.tsx and by the client while it fetches
 * (admin sessions), so the two look the same (CLS = 0, CLAUDE.md §40.10).
 */
export const MODULES_PAGE_WRAPPER = 'mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4';

export function ModulesBodySkeleton() {
  return (
    <div className="space-y-8" aria-hidden="true">
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full max-w-[62ch] space-y-2">
            <SkBox className="h-6 w-64 max-w-full" />
            <SkBox className="h-4 w-full" />
            <SkBox className="h-4 w-2/3" />
          </div>
          <SkBox className="h-12 w-full rounded-full sm:w-[250px]" />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="bz-card space-y-5 p-5 sm:p-6">
              <SkBox className="h-6 w-32" />
              <SkBox className="h-9 w-40" />
              <SkBox className="h-28 w-full" />
              <SkBox className="h-12 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="bz-card space-y-7 p-5 sm:p-6">
        {[4, 3].map((rows) => (
          <div key={rows}>
            <SkBox className="h-4 w-32" />
            <ul className="pn-list mt-1">
              {Array.from({ length: rows }).map((_, i) => (
                <li key={i} className="space-y-2 py-3">
                  <SkBox className="h-4 w-40 max-w-full" />
                  <SkBox className="h-3.5 w-full max-w-sm" />
                </li>
              ))}
            </ul>
          </div>
        ))}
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
