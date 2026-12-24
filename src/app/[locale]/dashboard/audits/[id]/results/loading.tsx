import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim sonuçları: başlık, dönem seçici, özet ve dikkat edilecek maddeler,
 * yanıt listesi. Sayfa sarmalayıcısıyla aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 lg:mb-6">
        <SkBox className="mb-3 h-4 w-40" />
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-8 w-72 max-w-full" />
          <SkBox className="h-11 w-11 shrink-0 rounded-full md:w-28" />
        </div>
        <SkBox className="mt-2.5 h-4 w-56 max-w-full" />
      </div>

      <SkBox className="h-[50px] w-full rounded-full sm:h-11 sm:w-[312px]" />

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-24" />
          <div className="mt-4 flex gap-10">
            <SkBox className="h-12 w-12" />
            <SkBox className="h-12 w-28" />
          </div>
        </div>
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-6 w-52" />
          <div className="mt-5 space-y-4">
            {[0, 1].map((i) => (
              <div key={i} className="space-y-2">
                <SkBox className="h-4 w-3/4" />
                <SkBox className="h-1.5 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bz-card p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SkBox className="mr-auto h-6 w-24" />
          <SkBox className="h-11 w-full rounded-full sm:w-[280px]" />
        </div>
        <ul className="pn-list mt-3">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-4 py-3">
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-40 max-w-full" />
                <SkBox className="h-3.5 w-24" />
              </div>
              <SkBox className="h-6 w-16 shrink-0" />
            </li>
          ))}
        </ul>
      </div>
    </SkPageShell>
  );
}
