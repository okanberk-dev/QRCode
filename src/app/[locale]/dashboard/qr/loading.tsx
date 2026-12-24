import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { QrPointsSkeleton } from './_components/QrPointsSkeleton';

/**
 * Owner QR codes: header (title, "QR oluştur" on the same line) and the one
 * list card. The business switch and the review-page filter only show for some
 * accounts, so they get no placeholder. The wizard and the print kit are
 * dialogs. (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 lg:mb-6">
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-9 w-40" />
          <SkBox className="h-11 w-[138px] shrink-0 rounded-full" />
        </div>
        <SkBox className="mt-2 hidden h-4 w-[420px] sm:block" />
      </div>
      <QrPointsSkeleton />
    </SkPageShell>
  );
}
