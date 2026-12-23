import { AttendanceSkeleton } from './_components/AttendanceSkeleton';
import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Staff hours: header with its two buttons, four tabs and the lead card of
 * "Bugün" with the day line. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={4}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1">
          <SkBox className="h-9 w-48" />
          <SkBox className="mt-2.5 h-4 w-[560px] max-w-full" />
          <SkBox className="mt-1.5 h-4 w-2/3 md:hidden" />
        </div>
        <div className="flex shrink-0 gap-2">
          <SkBox className="h-11 w-[178px] rounded-full" />
          <SkBox className="h-11 w-[142px] rounded-full" />
        </div>
      </div>
      <div className="flex gap-2">
        {[76, 82, 98, 88].map((width) => (
          <span key={width} className="h-10 rounded-full bg-pn-line" style={{ width }} />
        ))}
      </div>
      <AttendanceSkeleton />
    </SkPageShell>
  );
}
