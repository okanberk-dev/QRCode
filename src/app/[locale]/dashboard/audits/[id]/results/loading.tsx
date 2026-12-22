import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim sonuçları: yol göstergesi + başlık, dönem çipleri, yan yana iki kart
 * (özet, dikkat edilecek maddeler), yanıt listesi. Sayfa sarmalayıcısıyla
 * (`max-w-[1440px] space-y-4`) birebir aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={4}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1 space-y-3">
          <SkBox className="h-4 w-40" />
          <SkBox className="h-8 w-80 max-w-full" />
          <SkBox className="h-4 w-56 max-w-full" />
        </div>
        <SkBox className="h-11 w-52 rounded-full sm:h-9" />
      </div>

      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <SkBox key={i} className="h-11 w-[72px] rounded-full sm:h-8" />
        ))}
      </div>

      <div className="grid gap-2.5 lg:grid-cols-2">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="h-5 w-24" />
          <SkBox className="mt-2 h-3.5 w-28" />
          <div className="mt-6 flex gap-10">
            <SkBox className="h-12 w-16" />
            <SkBox className="h-12 w-28" />
          </div>
          <SkBox className="mt-6 h-[132px] w-full" />
        </div>
        <div className="bz-card space-y-5 p-5 sm:p-6">
          <SkBox className="h-5 w-52" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-2">
              <SkBox className="h-4 w-3/4" />
              <SkBox className="h-1.5 w-full" />
            </div>
          ))}
        </div>
      </div>

      <div className="bz-card p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SkBox className="mr-auto h-5 w-24" />
          <SkBox className="h-11 w-full rounded-full sm:w-[280px]" />
        </div>
        <ul className="pn-list mt-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="pn-list-row">
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-40" />
                <SkBox className="h-3 w-28" />
              </div>
              <SkBox className="h-5 w-14" />
            </li>
          ))}
        </ul>
      </div>
    </SkPageShell>
  );
}
