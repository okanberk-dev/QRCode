import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Customers: title with the state line (phones) or the row of numbers (lg+),
 * the group tabs with search and filters, then the list. Mirrors page.tsx,
 * CustomersToolbar and CustomerRows (CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 lg:mb-6">
        <div className="flex h-11 items-center justify-between gap-4">
          <SkBox className="h-8 w-36" />
          <SkBox className="hidden h-11 w-36 rounded-full md:block" />
        </div>
        <SkBox className="mt-1.5 h-4 w-64 max-w-full lg:hidden" />
      </div>
      <div className="hidden h-7 items-center gap-10 lg:flex">
        {Array.from({ length: 4 }).map((_, i) => (
          <SkBox key={i} className="h-5 w-32" />
        ))}
      </div>
      <div className="flex h-14 items-center justify-between gap-3">
        <div className="flex gap-5 overflow-hidden">
          {['w-14', 'w-14', 'w-12', 'w-16'].map((w, i) => (
            <SkBox key={i} className={`h-5 shrink-0 ${w}`} />
          ))}
        </div>
        <SkBox className="h-10 w-20 shrink-0 rounded-full lg:w-[400px]" />
      </div>
      <div className="bz-card overflow-hidden p-0">
        <div className="flex h-[52px] items-center justify-between px-5 sm:px-6">
          <SkBox className="h-4 w-24" />
          <SkBox className="h-4 w-10" />
        </div>
        <div className="divide-y divide-pn-line border-t border-pn-line">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex h-[72px] items-center justify-between gap-4 px-5 sm:px-6">
              <div className="min-w-0 space-y-2">
                <SkBox className="h-4 w-32" />
                <SkBox className="h-3.5 w-44 max-w-full" />
              </div>
              <div className="shrink-0 space-y-2">
                <SkBox className="h-3.5 w-16" />
                <SkBox className="ml-auto h-3.5 w-9" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkPageShell>
  );
}
