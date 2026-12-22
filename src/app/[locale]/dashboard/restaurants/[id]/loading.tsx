import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * One business: breadcrumb + name, the list of its areas, the customer page
 * card on the right. Mirrors RestaurantDetailClient. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={0}>
      <SkBox className="mb-3 h-4 w-44 rounded-full" />
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1 space-y-3">
          <SkBox className="h-8 w-64 max-w-full" />
          <SkBox className="h-4 w-72 max-w-full" />
        </div>
        <SkBox className="h-11 w-24 rounded-full" />
      </div>
      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="bz-card px-5 py-2 sm:px-6">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex h-[77px] items-center gap-3.5 border-t border-pn-line first:border-t-0">
              <SkBox className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-32 rounded-full" />
                <SkBox className="h-3 w-52 max-w-full rounded-full" />
              </div>
              <SkBox className="h-5 w-8 rounded-full" />
            </div>
          ))}
        </div>
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-36 rounded-full" />
          <SkBox className="mt-4 h-[196px] w-full rounded-[20px]" />
          <div className="mt-4 flex items-center gap-2">
            <SkBox className="h-4 flex-1 rounded-full" />
            <SkBox className="h-11 w-11 rounded-full" />
            <SkBox className="h-11 w-11 rounded-full" />
          </div>
        </div>
      </div>
    </SkPageShell>
  );
}
