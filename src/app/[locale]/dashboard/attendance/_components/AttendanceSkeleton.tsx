import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/** The lead card of "Bugün" while a business is loading: headline and six lanes. */
export function AttendanceSkeleton() {
  return (
    <div className="bz-card p-5 sm:p-6" aria-busy="true">
      <SkBox className="mt-1 h-12 w-56 max-w-full" />
      <div className="mt-8 space-y-7">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-6">
            <SkBox className="h-4 w-32 shrink-0" />
            <SkBox className="h-5 min-w-0 flex-1 rounded-full" />
            <SkBox className="hidden h-4 w-28 shrink-0 lg:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
