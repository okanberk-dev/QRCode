import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Owner home — structural clone of `dashboard/page.tsx` (CLAUDE.md §40.10:
 * same wrapper, same order, close heights): greeting + period button → the
 * last setup step → rating overview (2/3) beside "Sizi bekleyenler" → three
 * breakdown cards → activity (2/3) beside "Buaze ile". The rarer AI banner
 * and first-visit card get no placeholder.
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      {/* Same classes as the PageHeader primitive. */}
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1">
          <SkBox className="h-9 w-[340px] max-w-full" />
          <SkBox className="mt-2.5 h-4 w-52 max-w-full" />
        </div>
        <SkBox className="h-[46px] w-[164px] rounded-full" />
      </div>

      {/* Last setup step. */}
      <div className="bz-card px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <SkBox className="h-10 w-10 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 basis-[200px]">
            <SkBox className="h-4 w-56 max-w-full" />
            <SkBox className="mt-1.5 h-3.5 w-36" />
          </div>
          <SkBox className="h-11 w-full rounded-full sm:h-[38px] sm:w-[260px]" />
        </div>
      </div>

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
        {/* Rating overview. */}
        <div className="bz-card flex min-w-0 flex-col p-5 sm:p-6">
          <div className="flex h-11 items-start justify-between">
            <SkBox className="mt-1.5 h-5 w-28" />
            <SkBox className="h-11 w-11 rounded-full" />
          </div>
          <div className="mt-1 flex flex-col sm:grid sm:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
            <div className="pb-5 sm:pb-0 sm:pr-5">
              <SkBox className="h-[22px] w-28" />
              <SkBox className="mt-2 h-14 w-28 sm:h-16" />
              <SkBox className="mt-3 h-[26px] w-44 max-w-full rounded-full" />
            </div>
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex min-h-[48px] min-w-0 items-center justify-between gap-3 border-t border-pn-line sm:min-h-0 sm:flex-col sm:items-start sm:justify-end sm:gap-0 sm:border-l sm:border-t-0 sm:pl-4">
                <SkBox className="h-[22px] w-20" />
                <SkBox className="h-5 w-10 sm:mt-2 sm:h-8" />
                <SkBox className="h-[26px] w-16 rounded-full sm:mt-3" />
              </div>
            ))}
          </div>
          <SkBox className="mt-6 h-[180px] w-full sm:h-[220px]" />
          <SkBox className="mt-2 h-[18px] w-48" />
        </div>

        {/* Waiting for a reply. */}
        <div className="bz-card flex min-w-0 flex-col p-5 sm:p-6">
          <div className="flex h-11 items-start justify-between">
            <SkBox className="mt-1.5 h-5 w-36" />
            <SkBox className="h-8 w-8 rounded-full" />
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className={`flex gap-3.5 py-3 ${i > 0 ? 'border-t border-pn-line' : ''}`}>
              <SkBox className="h-10 w-10 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-32 max-w-full" />
                <SkBox className="h-3.5 w-full" />
                <SkBox className="h-3.5 w-20" />
              </div>
            </div>
          ))}
          <SkBox className="mt-3 h-[46px] w-full rounded-full" />
        </div>
      </div>

      {/* Stars, QR points, review pages. */}
      <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bz-card min-w-0 p-5 sm:p-6">
            <div className="flex h-11 items-start justify-between">
              <SkBox className="mt-1.5 h-5 w-36" />
              <SkBox className="h-11 w-11 rounded-full" />
            </div>
            <div className="flex flex-col gap-4 pt-2">
              {[0, 1, 2, 3].map((j) => (
                <SkBox key={j} className="h-7 w-full" />
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:items-start">
        {[6, 4].map((rows) => (
          <div key={rows} className="bz-card min-w-0 p-5 sm:p-6">
            <div className="flex h-11 items-start">
              <SkBox className="mt-1.5 h-5 w-36" />
            </div>
            {Array.from({ length: rows }, (_, j) => (
              <div key={j} className={`flex h-16 items-center gap-3.5 ${j > 0 ? 'border-t border-pn-line' : ''}`}>
                <SkBox className="h-10 w-10 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <SkBox className="h-4 w-40 max-w-full" />
                  <SkBox className="h-3.5 w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </SkPageShell>
  );
}
