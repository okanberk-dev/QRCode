// Denetim Merkezi, oluşturma + düzenleme iskeleti (`new/loading.tsx`,
// `[id]/edit/loading.tsx`). Sarmalayıcı ve satırlar gerçek sayfayla aynıdır
// (CLS=0, CLAUDE.md §40.10): oluşturma hazır listelerin satırlarıyla, düzenleme
// ad + hızlı ekleme + madde satırlarıyla açılır.

import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { WizardFooterSkeleton, WizardStepsSkeleton } from '@/components/ui/WizardSteps';

interface Props {
  mode: 'create' | 'edit';
}

function StartStep() {
  return (
    <div className="bz-card p-5 sm:p-6">
      <SkBox className="h-6 w-56 max-w-full" />
      <ul className="pn-list mt-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <li key={i} className="flex items-center gap-4 py-3 last:pb-0">
            <div className="min-w-0 flex-1 space-y-2">
              <SkBox className="h-4 w-60 max-w-full" />
              <SkBox className="h-3.5 w-36 max-w-full" />
            </div>
            <SkBox className="h-10 w-20 shrink-0 rounded-full" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemsStep() {
  return (
    <div className="bz-card p-5 sm:p-6">
      <SkBox className="mb-5 h-6 w-48 max-w-full" />
      <div className="space-y-2">
        <SkBox className="h-4 w-28" />
        <SkBox className="h-[46px] w-full rounded-full" />
      </div>
      <SkBox className="mb-3 mt-6 h-4 w-24" />
      <div className="flex gap-2">
        <SkBox className="h-[46px] min-w-0 flex-1 rounded-full" />
        <SkBox className="h-[46px] w-20 shrink-0 rounded-full" />
      </div>
      <SkBox className="mt-3 h-[46px] w-72 max-w-full rounded-full" />
      <ul className="pn-list mt-6 border-t border-pn-line">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="flex items-start gap-3 py-3">
            <SkBox className="h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2 sm:flex sm:items-center sm:gap-3 sm:space-y-0">
              <SkBox className="h-4 min-w-0 sm:flex-1" />
              <SkBox className="h-10 w-32 shrink-0 rounded-full" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function AuditBuilderSkeleton({ mode }: Props) {
  const isEdit = mode === 'edit';
  return (
    <div className="mx-auto max-w-[920px] space-y-4 px-4 py-6 sm:space-y-5 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      <div className="mb-4 space-y-2.5 lg:mb-6">
        <SkBox className="h-5 w-48 max-w-full" />
        <SkBox className="h-8 w-56" />
        <SkBox className="h-4 w-full max-w-[420px]" />
      </div>

      <WizardStepsSkeleton count={isEdit ? 2 : 3} />

      {isEdit ? <ItemsStep /> : <StartStep />}

      {isEdit && <WizardFooterSkeleton buttons={3} />}
    </div>
  );
}
