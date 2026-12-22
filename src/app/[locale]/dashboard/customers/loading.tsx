import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Customers: header, one card with four numbers, search + period, the groups
 * and the list. Mirrors page.tsx and CustomerRows (CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={2.5}>
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-end md:gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <SkBox className="h-7 w-40 max-w-full" />
          <SkBox className="h-4 w-96 max-w-full" />
        </div>
        <SkBox className="h-11 w-36 shrink-0 rounded-full" />
      </div>

      <div className="bz-card overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3 bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-6">
              <SkBox className="h-4 w-24" />
              <SkBox className="h-9 w-20" />
              <SkBox className="h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="@container space-y-2.5">
        <div className="flex flex-col gap-2 @min-[40rem]:flex-row">
          <SkBox className="h-11 w-full rounded-full @min-[40rem]:flex-1" />
          <SkBox className="h-11 w-full rounded-full @min-[40rem]:w-[224px]" />
        </div>
        <SkBox className="h-11 w-[560px] max-w-full rounded-full" />
      </div>

      <div className="bz-card overflow-hidden p-0">
        <div className="flex h-12 items-center justify-between border-b border-pn-line px-4 sm:px-6">
          <SkBox className="h-4 w-24" />
          <SkBox className="h-4 w-20" />
        </div>
        <div className="divide-y divide-pn-line">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-4 sm:px-6">
              <SkBox className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2 lg:max-w-[16rem]">
                <SkBox className="h-4 w-36 max-w-full" />
                <SkBox className="h-3.5 w-44 max-w-full" />
              </div>
              <SkBox className="hidden h-4 flex-1 lg:block" />
              <SkBox className="hidden h-10 w-20 shrink-0 rounded-full lg:block" />
            </div>
          ))}
        </div>
      </div>
    </SkPageShell>
  );
}
