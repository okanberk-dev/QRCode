import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Menü performansı skeleton (CLAUDE.md §40.10). One component, two users: the
 * segment loading.tsx and the client page while its first request is in
 * flight, so loading → loading → report never swaps layers. Same wrapper,
 * header, filter row, number card and cards as page.tsx.
 */
export const MENU_ANALYTICS_WRAPPER = 'mx-auto max-w-[1440px] space-y-3 px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4';

export function AnalyticsSkeleton() {
  return (
    <div className={MENU_ANALYTICS_WRAPPER} aria-hidden="true">
      <div className="mb-4 lg:mb-6">
        <SkBox className="h-5 w-24" />
        <SkBox className="mt-3 h-8 w-60 max-w-full" />
        <SkBox className="mt-2.5 h-4 w-64 max-w-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SkBox className="h-[42px] flex-1 rounded-full sm:w-[290px] sm:flex-none" />
        <SkBox className="h-11 w-11 rounded-full sm:w-[190px]" />
        <SkBox className="h-11 w-[190px] rounded-full max-sm:hidden" />
      </div>
      <div className="bz-card overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white p-4 max-sm:bg-pn-canvas sm:p-6">
              <SkBox className="h-4 w-24" />
              <SkBox className="mt-3 h-9 w-20" />
              <SkBox className="mt-4 h-5 w-32 max-w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.55fr)]">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-56 max-w-full" />
          <SkBox className="mt-4 h-[220px] w-full rounded-[18px] sm:h-[260px]" />
        </div>
        <div className="bz-card space-y-5 p-5 sm:p-6">
          <SkBox className="h-6 w-32" />
          {Array.from({ length: 5 }).map((_, i) => (
            <SkBox key={i} className="h-6 w-full" />
          ))}
        </div>
      </div>
      <div className="bz-card space-y-4 p-5 sm:p-6">
        <SkBox className="h-6 w-28" />
        {Array.from({ length: 6 }).map((_, i) => (
          <SkBox key={i} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}

export default AnalyticsSkeleton;
