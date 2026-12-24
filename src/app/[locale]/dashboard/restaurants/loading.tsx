import { SkBox, SkPageHeader, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Owner businesses: header, the four numbers in one card, one row per
 * business with its bars. Mirrors RestaurantsClient. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={2.5}>
      <SkPageHeader withActions titleWidth="w-44" />
      <div className="bz-card overflow-hidden p-0" aria-hidden="true">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white p-4 max-sm:bg-pn-canvas sm:p-6">
              <SkBox className="h-4 w-24 rounded-full" />
              <SkBox className="mt-4 h-8 w-16 rounded-full sm:h-10" />
              <SkBox className="mt-4 h-4 w-28 rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="bz-card overflow-hidden px-4 sm:px-5" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex h-[80px] items-center gap-6 border-t border-pn-line first:border-t-0">
            <SkBox className="h-10 w-10 shrink-0 rounded-full" />
            <SkBox className="h-4 w-36 rounded-full" />
            <SkBox className="hidden h-8 w-32 rounded-[8px] lg:block" />
            <SkBox className="hidden h-4 w-12 rounded-full lg:block" />
            <SkBox className="ml-auto h-10 w-24 rounded-full" />
          </div>
        ))}
      </div>
    </SkPageShell>
  );
}
