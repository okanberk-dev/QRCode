import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * One business: breadcrumb + name, the last 30 days, the customer page, the
 * plain list. Mirrors RestaurantDetailClient. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={0}>
      <div className="mb-3 flex h-8 items-center">
        <SkBox className="h-3.5 w-44" />
      </div>
      <div className="mb-4 lg:mb-6">
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-9 w-56 max-w-full" />
          <SkBox className="h-11 w-[116px] shrink-0 rounded-full" />
        </div>
        <SkBox className="mt-2 hidden h-4 w-72 sm:block" />
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr]">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-28" />
          <div className="mt-4 grid grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className={i > 0 ? 'border-l border-pn-line pl-4 sm:pl-5' : ''}>
                <SkBox className="h-4 w-20 max-w-full" />
                <SkBox className="mt-2 h-8 w-14" />
              </div>
            ))}
          </div>
        </div>
        <div className="bz-card p-5 sm:p-6 lg:row-span-2">
          <SkBox className="h-6 w-36" />
          <div className="mt-4 flex items-center gap-5 lg:block">
            <SkBox className="h-[116px] w-[116px] shrink-0 rounded-[12px] lg:mx-auto lg:h-[180px] lg:w-[180px]" />
            <div className="min-w-0 flex-1 lg:mt-4">
              <SkBox className="h-4 w-full max-w-[200px]" />
              <SkBox className="mt-4 h-4 w-32" />
            </div>
          </div>
        </div>
        <div className="bz-card px-5 py-2 sm:px-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex h-[57px] items-center justify-between border-t border-pn-line first:border-t-0">
              <SkBox className="h-4 w-36" />
              <SkBox className="h-4 w-12" />
            </div>
          ))}
        </div>
      </div>
    </SkPageShell>
  );
}
