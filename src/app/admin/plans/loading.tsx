import { SkBox, SkPageHeader, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/** Clones page.tsx (CLAUDE.md §40.10): title, four numbers in one card, the plans, who is on which. */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={3}>
      <SkPageHeader titleWidth="w-44" />

      <div className="bz-card overflow-hidden p-0">
        <div className="grid grid-cols-2 gap-px bg-pn-line lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-6">
              <SkBox className="my-1 h-4 w-20" />
              <SkBox className="mt-2 h-7 w-24 sm:h-8" />
              <SkBox className="mt-3 h-3 w-28 max-w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3 pt-3">
          <SkBox className="h-6 w-40" />
          <SkBox className="h-11 w-32 rounded-full" />
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bz-card p-5 sm:p-6">
              <SkBox className="h-6 w-28" />
              <SkBox className="mt-2 h-3 w-20" />
              <SkBox className="mt-5 h-9 w-32" />
              <div className="mt-5 space-y-3">
                {Array.from({ length: 4 }).map((__, j) => (
                  <SkBox key={j} className="h-4 w-3/4" />
                ))}
              </div>
              <SkBox className="mt-6 h-11 w-24 rounded-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="bz-card p-5 sm:p-6">
            <SkBox className="h-6 w-40" />
            <div className="mt-5 space-y-5">
              {Array.from({ length: 4 }).map((__, j) => (
                <SkBox key={j} className="h-4 w-full" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkPageShell>
  );
}
