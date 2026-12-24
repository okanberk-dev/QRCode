import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/** İşletme ekle: title and the one question of the first screen. */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[920px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <SkBox className="mb-3 h-4 w-44 max-md:hidden" />
      <SkBox className="mb-5 h-9 w-44 sm:mb-6" />
      <div className="bz-card p-5 sm:p-6">
        <SkBox className="h-6 w-48" />
        <SkBox className="mt-3 h-4 w-64 max-w-full" />
        <SkBox className="mt-6 h-11 w-full rounded-full" />
        <SkBox className="mt-4 h-11 w-32 rounded-full" />
      </div>
    </div>
  );
}
