// Denetim Merkezi — sihirbaz (oluştur + düzenle) iskeleti.
//
// `new/loading.tsx` ve `[id]/edit/loading.tsx` aynı iskeleti paylaşır. Sarmalayıcı
// gerçek sayfayla birebir aynıdır (`max-w-[920px] space-y-4 sm:space-y-5 px-4
// sm:px-7 py-6 lg:pb-8 lg:pt-4`, CLAUDE.md §40.10 CLS=0).
//
// Oluşturma 1. adımda açılır (şablon kartları + boş başlangıç, eylem çubuğu yok);
// düzenleme maddelerde açılır (ad + hızlı ekleme + satırlar; Vazgeç / Kaydet / İleri).

import { SkBox } from '@/components/ui/skeletons/PageSkeleton';
import { WizardFooterSkeleton, WizardStepsSkeleton } from '@/components/ui/WizardSteps';

interface Props {
  mode: 'create' | 'edit';
}

function StartStep() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="flex min-h-11 items-center justify-between gap-3 sm:min-h-9">
          <SkBox className="h-5 w-64 max-w-full" />
          <SkBox className="h-9 w-28 shrink-0 rounded-full" />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className={`flex flex-col gap-3 rounded-[24px] bg-white p-4 max-sm:bg-[#F6F6F6] sm:p-5 ${i >= 3 ? 'max-sm:hidden' : ''}`}
            >
              <SkBox className="h-5 w-3/4" />
              <div className="space-y-2">
                <SkBox className="h-3.5 w-full" />
                <SkBox className="h-3.5 w-5/6" />
                <SkBox className="h-3.5 w-2/3" />
              </div>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                <SkBox className="h-3.5 w-28" />
                <SkBox className="h-9 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <SkBox className="h-5 w-32" />
        <div className="grid gap-2.5 sm:grid-cols-2">
          <SkBox className="h-[92px] w-full rounded-[24px]" />
          <SkBox className="h-[92px] w-full rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}

function ItemsStep() {
  return (
    <div className="bz-card p-5 sm:p-7">
      <SkBox className="mb-5 h-5 w-48 max-w-full sm:mb-6" />
      <div className="space-y-2">
        <SkBox className="h-4 w-28" />
        <SkBox className="h-[46px] w-full rounded-full" />
      </div>
      <SkBox className="mb-3 mt-6 h-4 w-24" />
      <div className="space-y-3">
        {/* Hızlı ekleme: metin + Ekle, altında cevap türü çipleri */}
        <div className="space-y-3 rounded-[18px] bg-pn-canvas p-3 sm:p-4">
          <div className="flex gap-2">
            <SkBox className="h-[46px] min-w-0 flex-1 rounded-full" />
            <SkBox className="h-[46px] w-24 shrink-0 rounded-full" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['w-24', 'w-16', 'w-20', 'w-12', 'w-20'].map((w, i) => (
              <SkBox key={i} className={`h-11 ${w} rounded-full sm:h-8`} />
            ))}
          </div>
        </div>

        {/* Madde satırları: tek sıra */}
        <ol className="space-y-1.5">
          {Array.from({ length: 5 }).map((_, i) => (
            <li key={i} className="flex min-h-[96px] items-start gap-3 rounded-[16px] bg-pn-canvas p-3 sm:min-h-[52px] sm:items-center">
              <SkBox className="h-4 w-4 shrink-0" />
              <SkBox className="h-4 min-w-0 flex-1" />
              <SkBox className="hidden h-8 w-32 shrink-0 rounded-full sm:block" />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export default function AuditBuilderSkeleton({ mode }: Props) {
  const isEdit = mode === 'edit';
  return (
    <div className="mx-auto max-w-[920px] space-y-4 px-4 py-6 sm:space-y-5 sm:px-7 lg:pb-8 lg:pt-4" aria-busy="true">
      {/* PageHeader: yol göstergesi (sm+) + başlık (+ açıklama) */}
      <div className="mb-5 space-y-2.5 lg:mb-6">
        <SkBox className="hidden h-5 w-48 sm:block" />
        <SkBox className="h-8 w-56" />
        {!isEdit && <SkBox className="h-4 w-full max-w-[460px]" />}
      </div>

      <WizardStepsSkeleton count={isEdit ? 2 : 3} />

      {isEdit ? <ItemsStep /> : <StartStep />}

      {isEdit && <WizardFooterSkeleton buttons={3} />}
    </div>
  );
}
