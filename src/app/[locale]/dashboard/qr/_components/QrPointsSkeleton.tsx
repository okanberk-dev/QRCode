import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Placeholder of <QrPointsCard>: title + period switch, four numbers, then
 * the rows (48px code, name, number columns from lg, two buttons). Used by
 * the route `loading.tsx` and by QrClient while a business's codes load, so
 * both look like one state (CLAUDE.md §40.10).
 */
export function QrPointsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="bz-card p-5 sm:p-6" aria-hidden="true">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SkBox className="mt-1.5 h-5 w-44" />
        <SkBox className="h-[44px] w-[214px] rounded-full" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-y-5 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`min-w-0 ${i % 2 ? 'border-l border-pn-line pl-4' : ''} ${i > 0 ? 'sm:border-l sm:border-pn-line sm:pl-5' : ''}`}>
            <SkBox className="h-4 w-20" />
            <SkBox className="mt-2.5 h-8 w-16" />
          </div>
        ))}
      </div>
      <div className="mt-6">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={`flex min-h-[76px] items-center gap-3.5 py-3 ${i > 0 ? 'border-t border-pn-line' : ''}`}>
            <SkBox className="h-12 w-12 shrink-0 rounded-[10px]" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkBox className="h-4 w-32 max-w-full" />
              <SkBox className="h-3.5 w-44 max-w-full lg:hidden" />
            </div>
            <SkBox className="hidden h-4 w-[360px] lg:block" />
            <SkBox className="h-10 w-10 shrink-0 rounded-full lg:w-[92px]" />
            <SkBox className="h-10 w-10 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
