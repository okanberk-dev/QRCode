import {
  SkBox,
  SkPageHeader,
  SkPageShell,
} from '@/components/ui/skeletons/PageSkeleton';

/**
 * Admin analytics: header, filter row, summary card (AnalyticsKpiGrid), trend
 * chart, channels / stars / topics row, busy hours, insights (CLAUDE.md
 * §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={3.5}>
      <SkPageHeader titleWidth="w-40" />
      <div className="flex flex-wrap items-center gap-2">
        <SkBox className="h-11 w-72 rounded-full" />
        <SkBox className="h-8 w-80 max-w-full rounded-full" />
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
      <div className="bz-card space-y-3 p-5 sm:p-6">
        <SkBox className="h-6 w-56" />
        <SkBox className="h-72 w-full" />
      </div>
      <div className="grid gap-3.5 lg:grid-cols-[1.4fr_1fr_1fr]">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="bz-card space-y-3 p-5 sm:p-6">
            <SkBox className="h-6 w-40" />
            <SkBox className="h-48 w-full" />
          </div>
        ))}
      </div>
      <div className="bz-card space-y-3 p-5 sm:p-6">
        <SkBox className="h-6 w-36" />
        <SkBox className="h-[300px] w-full" />
      </div>
      <div className="bz-card space-y-3 p-5 sm:p-6">
        <SkBox className="h-10 w-48" />
        <SkBox className="h-28 w-full" />
      </div>
    </SkPageShell>
  );
}
