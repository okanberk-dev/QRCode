import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Owner analytics: header, filter row, one summary card with four numbers,
 * the daily bars, a 2 × 2 of breakdown cards, busy hours and the topics.
 * Same wrapper, grids and gaps as page.tsx (CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={2.5}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="space-y-2.5">
          <SkBox className="h-9 w-36" />
          <SkBox className="h-4 w-60" />
        </div>
        <SkBox className="h-11 w-36 rounded-full" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SkBox className="h-[52px] w-full rounded-full sm:h-[44px] sm:w-[362px]" />
        <SkBox className="h-11 w-full rounded-full sm:w-[190px]" />
      </div>

      <div className="bz-card overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-3 bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-6">
              <SkBox className="h-4 w-24" />
              <SkBox className="h-9 w-20" />
              <SkBox className="h-6 w-32 rounded-full" />
              <SkBox className="h-4 w-36 max-w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-48" />
        <SkBox className="h-4 w-64" />
        <SkBox className="h-[220px] w-full sm:h-[260px]" />
        <SkBox className="h-4 w-40" />
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2">
        {['w-48', 'w-36', 'w-52', 'w-48'].map((w, i) => (
          <div key={i} className="bz-card space-y-4 p-5 sm:p-6">
            <SkBox className={`h-6 ${w}`} />
            <SkBox className="h-[236px] w-full" />
          </div>
        ))}
      </div>

      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-36" />
        <SkBox className="h-4 w-64" />
        <SkBox className="h-[300px] w-full" />
      </div>

      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-48" />
        <SkBox className="h-24 w-full" />
      </div>
    </SkPageShell>
  );
}
