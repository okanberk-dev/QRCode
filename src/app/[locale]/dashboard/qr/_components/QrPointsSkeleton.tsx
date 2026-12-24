import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Placeholder of <QrPointsCard>: the period, one line of totals, then the rows
 * (48px code, name, number columns from lg, the buttons). Used by the route
 * `loading.tsx` and by QrClient while a business's codes load, so both look
 * like one state (CLAUDE.md §40.10).
 */
export function QrPointsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="bz-card p-5 sm:p-6" aria-hidden="true">
      <SkBox className="h-[26px] w-32" />
      <SkBox className="mt-2 h-[17px] w-64 max-w-full" />
      <div className="mt-3 lg:mt-12">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={`flex min-h-[72px] items-center gap-3.5 py-3 ${i > 0 ? 'border-t border-pn-line' : ''}`}>
            <SkBox className="h-12 w-12 shrink-0 rounded-[10px]" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkBox className="h-4 w-32 max-w-full" />
              <SkBox className="h-3.5 w-44 max-w-full lg:hidden" />
            </div>
            <SkBox className="hidden h-4 w-[360px] lg:block" />
            <SkBox className="hidden h-9 w-[92px] shrink-0 rounded-full sm:block" />
            <SkBox className="h-5 w-5 shrink-0 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
