import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { FeedbackListSkeletonRow } from './_components/FeedbackList';
import { FeedbackDetailSkeleton } from './_components/FeedbackDetail';

/**
 * Owner reviews inbox skeleton — §40.10: a structural clone of page.tsx so
 * nothing moves on hydration. The same head and toolbar padding and the same
 * two panes (360 / 420 / 480 list + detail, 12px apart). The list rows and the
 * detail placeholder are the very components the page renders while its own
 * fetch is in flight.
 */
export default function Loading() {
  return (
    <div className="flex min-h-full w-full min-w-0 flex-col lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      {/* Head: title, source switch, secondary jobs, state line. */}
      <div className="px-4 pb-2 pt-5 sm:px-7 lg:pb-4 lg:pt-4" aria-hidden="true">
        <div className="flex h-[50px] items-center gap-3 sm:h-11">
          <SkBox className="h-8 w-28 lg:w-36" />
          <SkBox className="h-[42px] w-[140px] rounded-full md:w-[310px]" />
          <SkBox className="ml-auto h-11 w-11 rounded-full md:w-40" />
        </div>
        <div className="mt-1.5 flex h-[21px] items-center">
          <SkBox className="h-[17px] w-56 max-w-full" />
        </div>
      </div>

      {/* Toolbar — the one row of InboxToolbar. */}
      <div className="flex items-center gap-2 px-4 pb-2 pt-1 sm:px-7 sm:pb-3 lg:pt-0" aria-hidden="true">
        <SkBox className="h-[50px] min-w-0 flex-1 rounded-full sm:h-[42px] lg:max-w-[520px]" />
        <div className="w-24 shrink-0 lg:hidden" />
        <SkBox className="ml-auto hidden h-[42px] w-[290px] rounded-full lg:block" />
      </div>

      <div className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-3 lg:overflow-hidden lg:px-7 lg:pb-6 xl:grid-cols-[420px_minmax(0,1fr)] 2xl:grid-cols-[480px_minmax(0,1fr)]">
        <div className="min-h-0 pb-4 sm:mx-7 sm:mb-6 sm:rounded-[24px] sm:bg-white sm:py-1.5 lg:m-0 lg:overflow-hidden">
          {Array.from({ length: 7 }).map((_, i) => (
            <FeedbackListSkeletonRow key={i} />
          ))}
        </div>
        <div className="hidden min-w-0 bg-white lg:block lg:rounded-[28px]">
          <FeedbackDetailSkeleton />
        </div>
      </div>
    </div>
  );
}
