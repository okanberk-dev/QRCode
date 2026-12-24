import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Owner businesses: title with "İşletme ekle", one line of numbers, one row per
 * business. Mirrors RestaurantsClient. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={3}>
      <div className="mb-4 lg:mb-6">
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-9 w-36" />
          <SkBox className="h-11 w-[142px] shrink-0 rounded-full" />
        </div>
        <SkBox className="mt-2 h-4 w-72 max-w-full" />
      </div>
      <div className="bz-card px-5 py-2 sm:px-6" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex min-h-[64px] items-center gap-3.5 border-t border-pn-line py-3 first:border-t-0 lg:min-h-[78px]">
            <SkBox className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkBox className="h-4 w-36 max-w-full" />
              <SkBox className="h-3.5 w-24" />
            </div>
            <SkBox className="hidden h-8 w-32 lg:block" />
            <SkBox className="h-8 w-12" />
          </div>
        ))}
      </div>
    </SkPageShell>
  );
}
