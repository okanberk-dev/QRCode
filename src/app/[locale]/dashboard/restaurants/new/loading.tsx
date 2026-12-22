import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { WizardFooterSkeleton, WizardStepsSkeleton } from '@/components/ui/WizardSteps';

/**
 * "İşletme oluştur": breadcrumb + title + one line, the stepper, the first
 * step's two cards (Google search, business details with sector pills) and the
 * action bar. Narrow form tier (max 920) like the page wrapper.
 * (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={920} space={3}>
      {/* Back link: 44px tap target below sm, 32px above. */}
      <div className="flex h-11 items-center sm:h-8">
        <SkBox className="h-4 w-32" />
      </div>
      {/* PageHeader (no eyebrow) + its mb-5 */}
      <div className="space-y-2.5 pb-2">
        <SkBox className="hidden h-5 w-48 sm:block" />
        <SkBox className="h-8 w-56" />
        <SkBox className="h-4 w-80 max-w-full" />
      </div>
      <div className="space-y-4 sm:space-y-5">
        <WizardStepsSkeleton count={3} />
        <div className="space-y-2.5">
          <div className="bz-card space-y-5 p-5 sm:p-7">
            <div className="space-y-2">
              <SkBox className="h-5 w-64 max-w-full" />
              <SkBox className="h-4 w-96 max-w-full" />
            </div>
            <div className="flex gap-2">
              <SkBox className="h-[46px] flex-1 rounded-full" />
              <SkBox className="h-[46px] w-[88px] rounded-full" />
            </div>
          </div>
          <div className="bz-card space-y-5 p-5 sm:p-7">
            <div className="space-y-2">
              <SkBox className="h-5 w-40" />
              <SkBox className="h-4 w-72 max-w-full" />
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="space-y-2">
                  <SkBox className="h-4 w-24" />
                  <SkBox className="h-[46px] w-full rounded-full" />
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {['w-40', 'w-36', 'w-44', 'w-36', 'w-32', 'w-36', 'w-32', 'w-40', 'w-24', 'w-24'].map((w, i) => (
                <SkBox key={i} className={`h-11 rounded-full ${w}`} />
              ))}
            </div>
          </div>
        </div>
        <WizardFooterSkeleton />
      </div>
    </SkPageShell>
  );
}
