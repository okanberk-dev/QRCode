import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Loyalty page: title with its state, the section tabs, the till with the
 * session card, the numbers. Wrapper matches LoyaltyClient (CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <div className="mb-4 lg:mb-6">
        <SkBox className="h-8 w-44 max-w-full lg:h-9" />
        <SkBox className="mt-2.5 h-4 w-56 max-w-full" />
      </div>
      <SkBox className="h-[50px] w-full max-w-[560px] rounded-full sm:h-[42px]" />
      <div className="mt-3 grid gap-3 sm:mt-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="bz-card flex flex-wrap gap-2 p-5 sm:p-6">
          <SkBox className="h-[52px] basis-full rounded-full sm:flex-1 sm:basis-0" />
          <SkBox className="h-[52px] w-[116px] rounded-full max-sm:flex-1" />
          <SkBox className="h-[52px] w-[116px] rounded-full" />
        </div>
        <div className="bz-card p-5 max-lg:hidden sm:p-6">
          <SkBox className="h-5 w-28" />
          <SkBox className="mt-4 h-4 w-full" />
        </div>
      </div>
      <div className="bz-card mt-3 grid grid-cols-2 gap-x-6 gap-y-4 p-5 sm:p-6 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <SkBox className="h-3.5 w-20" />
            <SkBox className="h-7 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
