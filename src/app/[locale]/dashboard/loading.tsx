import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/** One feedback or activity row: badge, name, words. */
function Row({ lines = 1, first = false }: { lines?: 1 | 2; first?: boolean }) {
  return (
    <div className={`flex gap-3.5 py-3 ${first ? '' : 'border-t border-pn-line'}`}>
      <SkBox className="h-10 w-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1">
        <SkBox className="mt-1 h-4 w-32 max-w-full" />
        <SkBox className="mt-2 h-3.5 w-full" />
        {lines === 2 && <SkBox className="mt-2 h-3.5 w-2/3" />}
      </div>
    </div>
  );
}

/**
 * Owner home — structural clone of `dashboard/page.tsx` (CLAUDE.md §40.10:
 * same wrapper, same order, close heights): greeting with today's line →
 * "Sizi bekleyenler" (right column on wide screens) → the period's numbers and
 * chart → activity → "Buaze ile". Setup, first-visit and topic cards are the
 * rarer case and get no placeholder.
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      {/* Same classes as the PageHeader primitive. */}
      <div className="mb-5 lg:mb-6">
        <SkBox className="h-9 w-[300px] max-w-full" />
        <SkBox className="mt-2.5 h-4 w-64 max-w-full" />
      </div>

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="bz-card min-w-0 p-5 sm:p-6 lg:col-start-2 lg:row-start-1">
          <SkBox className="mb-2 h-6 w-44" />
          {[0, 1, 2].map((i) => (
            <Row key={i} lines={2} first={i === 0} />
          ))}
          <SkBox className="mt-2 h-[46px] w-full rounded-full" />
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <div className="bz-card min-w-0 p-5 sm:p-6">
            <SkBox className="mb-6 h-6 w-32" />
            <div className="@container">
            <div className="flex flex-col @min-[440px]:grid @min-[440px]:grid-cols-3 @min-[620px]:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
              <div className="pb-5 @min-[440px]:col-span-3 @min-[620px]:col-span-1 @min-[620px]:pb-0 @min-[620px]:pr-5">
                <SkBox className="h-[18px] w-24" />
                <SkBox className="mt-2 h-14 w-28 @min-[440px]:h-16" />
                <SkBox className="mt-3 h-[26px] w-44 max-w-full rounded-full" />
              </div>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="flex min-h-[48px] min-w-0 items-center justify-between gap-3 border-t border-pn-line @min-[440px]:min-h-0 @min-[440px]:flex-col @min-[440px]:items-start @min-[440px]:justify-end @min-[440px]:gap-0 @min-[440px]:border-l @min-[440px]:border-t-0 @min-[440px]:pl-4 @max-[620px]:[&:nth-child(2)]:border-l-0 @max-[620px]:[&:nth-child(2)]:pl-0"
                >
                  <SkBox className="h-[18px] w-20" />
                  <SkBox className="h-5 w-10 @min-[440px]:mt-2 @min-[440px]:h-8" />
                  <SkBox className="h-[26px] w-16 rounded-full @min-[440px]:mt-3" />
                </div>
              ))}
            </div>
            </div>
            <SkBox className="mt-6 h-[180px] w-full sm:h-[240px]" />
            <SkBox className="mt-2 h-[18px] w-48" />
          </div>
          <div className="bz-card min-w-0 p-5 sm:p-6">
            <SkBox className="mb-3 h-6 w-40" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Row key={i} first={i === 0} />
            ))}
          </div>
        </div>

        <div className="bz-card min-w-0 p-5 sm:p-6 lg:col-start-2 lg:row-start-2">
          <SkBox className="h-6 w-28" />
          {[0, 1, 2].map((i) => (
            <div key={i} className={`flex h-[72px] items-center justify-between gap-4 ${i > 0 ? 'border-t border-pn-line' : ''}`}>
              <SkBox className="h-4 w-32" />
              <SkBox className="h-6 w-20" />
            </div>
          ))}
        </div>
      </div>
    </SkPageShell>
  );
}
