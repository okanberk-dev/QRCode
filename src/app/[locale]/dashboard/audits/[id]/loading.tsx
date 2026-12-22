import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim detayı: yol göstergesi + başlık, solda iki kart (yanıtlar, maddeler),
 * sağda paylaşım kartı (telefonda üstte). Sayfa sarmalayıcısıyla
 * (`max-w-[1440px] space-y-4`) birebir aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={4}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1 space-y-3">
          <SkBox className="h-4 w-40" />
          <SkBox className="h-8 w-80 max-w-full" />
          <SkBox className="h-4 w-96 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <SkBox className="h-11 w-28 rounded-full sm:h-9" />
          <SkBox className="h-11 w-11 rounded-full sm:h-9 sm:w-9" />
        </div>
      </div>

      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="bz-card space-y-4 p-5 sm:p-6 lg:order-2">
          <SkBox className="h-5 w-32" />
          <SkBox className="h-3.5 w-full" />
          <div className="flex gap-2">
            <SkBox className="h-11 flex-1 rounded-full" />
            <SkBox className="h-11 w-[124px] rounded-full" />
          </div>
          <div className="flex gap-2">
            <SkBox className="h-11 w-32 rounded-full sm:h-9" />
            <SkBox className="h-11 w-28 rounded-full sm:h-9" />
          </div>
          <SkBox className="h-[92px] w-full" />
        </div>
        <div className="space-y-2.5 lg:order-1">
          {[0, 1].map((card) => (
            <div key={card} className="bz-card p-5 sm:p-6">
              <SkBox className="h-5 w-32" />
              <SkBox className="mt-2 h-3.5 w-40" />
              <ul className="pn-list mt-3">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="pn-list-row">
                    <div className="min-w-0 flex-1 space-y-2">
                      <SkBox className="h-4 w-2/3" />
                      <SkBox className="h-3 w-1/4" />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </SkPageShell>
  );
}
