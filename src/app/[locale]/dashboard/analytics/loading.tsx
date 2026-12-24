import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Owner analytics: header, the period row, one summary card with four numbers,
 * the daily bars, a 2 × 2 of breakdown cards, busy hours and the topics.
 * Same wrapper, grids and gaps as page.tsx (CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 lg:mb-6">
        <div className="flex h-11 items-center justify-between gap-4">
          <SkBox className="h-8 w-32" />
          <SkBox className="hidden h-11 w-36 rounded-full md:block" />
        </div>
        <SkBox className="mt-1.5 h-4 w-60 max-w-full" />
      </div>

      <div className="flex items-center gap-2">
        <SkBox className="h-[42px] w-full rounded-full md:w-[380px]" />
        <SkBox className="hidden h-11 w-[190px] rounded-full md:block" />
      </div>

      <div className="bz-card overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2.5 bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-6">
              <SkBox className="h-5 w-24" />
              <SkBox className="h-8 w-20" />
              <SkBox className="h-4 w-32 max-w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-48" />
        <SkBox className="h-4 w-64 max-w-full" />
        <SkBox className="h-[220px] w-full sm:h-[260px]" />
        <SkBox className="h-4 w-40" />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {['w-48', 'w-36', 'w-52', 'w-48'].map((w, i) => (
          <div key={i} className="bz-card space-y-4 p-5 sm:p-6">
            <SkBox className={`h-6 ${w}`} />
            <SkBox className="h-[220px] w-full" />
          </div>
        ))}
      </div>

      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-36" />
        <SkBox className="h-4 w-64 max-w-full" />
        <SkBox className="h-[300px] w-full" />
      </div>
    </SkPageShell>
  );
}
