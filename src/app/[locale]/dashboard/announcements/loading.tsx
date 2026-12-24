import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/** Duyurular: the title and one card with the list. */
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[860px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <SkBox className="mb-5 h-9 w-40 sm:mb-6" />
      <div className="bz-card px-5 sm:px-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`space-y-2.5 py-5 sm:py-6 ${i > 0 ? 'border-t border-pn-line' : ''}`}>
            <SkBox className="h-5 w-64 max-w-full" />
            <SkBox className="h-3.5 w-32" />
            <SkBox className="h-4 w-full max-w-[560px]" />
          </div>
        ))}
      </div>
    </div>
  );
}
