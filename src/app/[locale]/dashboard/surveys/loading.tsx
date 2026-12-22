import { SkBox, SkPageHeader } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Anketler skeleton: header, one toolbar row and the list card, in the same
 * wrapper as SurveysClient (CLAUDE.md §40.10). The business tabs only exist
 * for owners with several businesses, which the skeleton cannot know, so one
 * neutral row keeps the shift small in both cases.
 */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <SkPageHeader titleWidth="w-36" withActions />
      <div className="mb-4 flex min-h-10 items-center">
        <SkBox className="h-4 w-56 max-w-full" />
      </div>
      <ul className="bz-card pn-list px-5 py-2 sm:px-6" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="pn-list-row flex-wrap gap-y-3 !py-4 sm:flex-nowrap sm:!gap-6">
            <div className="min-w-0 basis-full space-y-2.5 sm:flex-1 sm:basis-0">
              <SkBox className="h-4 w-64 max-w-full" />
              <SkBox className="h-3.5 w-72 max-w-full" />
            </div>
            <SkBox className="h-6 w-20" />
            <div className="ml-auto flex items-center gap-2">
              <SkBox className="h-11 w-[132px] rounded-full sm:h-9" />
              <SkBox className="h-11 w-11 rounded-full sm:h-9 sm:w-9" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
