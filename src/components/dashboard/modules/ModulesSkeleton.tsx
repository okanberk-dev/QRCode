import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Modüller page skeleton: the page's own wrapper, header, summary card and
 * seven module cards. Used by loading.tsx and by the client while it fetches
 * (admin sessions), so the two look the same (CLS = 0, CLAUDE.md §40.10).
 */
export const MODULES_PAGE_WRAPPER = 'mx-auto max-w-[1280px] px-4 sm:px-7 py-6 lg:py-8 space-y-6';
export const MODULES_GRID = 'grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3';

export function ModulesBodySkeleton() {
  return (
    <>
      <div className="bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6" aria-hidden="true">
        <SkBox className="h-10 w-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2">
          <SkBox className="h-5 w-56 max-w-full" />
          <SkBox className="h-4 w-full max-w-xl" />
        </div>
        <SkBox className="h-11 w-40 rounded-full" />
      </div>
      <ul className={MODULES_GRID} aria-hidden="true">
        {Array.from({ length: 7 }).map((_, i) => (
          <li key={i} className="bz-card flex min-h-[300px] flex-col p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <SkBox className="h-10 w-10 rounded-full" />
              <SkBox className="h-6 w-24 rounded-full" />
            </div>
            <SkBox className="mt-4 h-6 w-44" />
            <SkBox className="mt-2 h-4 w-full" />
            <SkBox className="mt-5 h-8 w-28" />
            <SkBox className="mt-3 h-4 w-5/6" />
            <div className="mt-auto pt-5">
              <SkBox className="h-11 w-full rounded-full" />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ModulesPageSkeleton() {
  return (
    <div className={MODULES_PAGE_WRAPPER}>
      <div className="mb-5 lg:mb-6">
        <SkBox className="hidden h-4 w-40 sm:block" />
        <SkBox className="mt-3 h-9 w-48" />
        <SkBox className="mt-3 h-4 w-96 max-w-full" />
      </div>
      <ModulesBodySkeleton />
    </div>
  );
}
