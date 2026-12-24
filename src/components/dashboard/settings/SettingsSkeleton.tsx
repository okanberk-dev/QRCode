import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Placeholder of a `<SettingsLayout>` page, at the sizes of the real one: the
 * list of sections on phones, the section list and a first form from md up.
 */
export function SettingsSkeleton({
  sections,
  fields,
  crumbs = false,
}: {
  sections: number;
  fields: number;
  crumbs?: boolean;
}) {
  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <div className="mb-5 sm:mb-6">
        {crumbs && <SkBox className="mb-3 h-4 w-52 max-md:hidden" />}
        <SkBox className="h-9 w-48 max-w-full" />
      </div>

      <div className="bz-card px-5 py-2 md:hidden">
        {Array.from({ length: sections }).map((_, i) => (
          <div key={i} className={`flex min-h-[56px] items-center ${i > 0 ? 'border-t border-pn-line' : ''}`}>
            <SkBox className="h-4 w-36" />
          </div>
        ))}
      </div>

      <div className="hidden grid-cols-1 gap-6 md:grid lg:grid-cols-[212px_minmax(0,1fr)] lg:gap-8">
        <div className="bz-card space-y-1 self-start p-2 max-lg:hidden">
          {Array.from({ length: sections }).map((_, i) => (
            <div key={i} className="flex h-10 items-center px-3">
              <SkBox className="h-4 w-32" />
            </div>
          ))}
        </div>
        <SkBox className="h-11 w-full max-w-[560px] rounded-full lg:hidden" />
        <div className="min-w-0 max-w-[860px]">
          <SkBox className="mb-4 h-7 w-40" />
          <div className="bz-card space-y-5 p-6">
            <SkBox className="h-6 w-32" />
            {Array.from({ length: fields }).map((_, i) => (
              <div key={i} className="space-y-2">
                <SkBox className="h-4 w-28" />
                <SkBox className="h-11 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsSkeleton;
