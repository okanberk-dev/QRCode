import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { QrPointsSkeleton } from './_components/QrPointsSkeleton';

/**
 * Owner QR codes: header (title, one or two lines, "QR oluştur") and the one
 * list card. The business tabs and the review-page filter only show for some
 * accounts, so they get no placeholder. The wizard and the print kit are
 * dialogs. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={4}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1">
          <SkBox className="h-9 w-44" />
          <SkBox className="mt-2.5 h-4 w-[520px] max-w-full" />
          <SkBox className="mt-1.5 h-4 w-2/3 md:hidden" />
        </div>
        <SkBox className="h-11 w-[142px] shrink-0 rounded-full" />
      </div>
      <QrPointsSkeleton />
    </SkPageShell>
  );
}
