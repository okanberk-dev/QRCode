import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Yanıt incelemesi: yol göstergesi + başlık, puan ve cevapların tek kartı, not
 * kartı. Sayfa sarmalayıcısı (`max-w-[920px] space-y-4`) ile birebir aynı
 * (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={920} space={4}>
      <div className="mb-5 space-y-3 lg:mb-6">
        <SkBox className="h-4 w-64 max-w-full" />
        <SkBox className="h-8 w-48 max-w-full" />
        <SkBox className="h-4 w-40 max-w-full" />
      </div>

      <div className="bz-card p-5 sm:p-6">
        <div className="flex items-end justify-between gap-6">
          <div className="space-y-2">
            <SkBox className="h-5 w-28" />
            <SkBox className="h-4 w-48" />
          </div>
          <SkBox className="h-10 w-28" />
        </div>
        <ul className="pn-list mt-4 border-t border-pn-line">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <li key={i} className="pn-list-row">
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-3/4" />
                <SkBox className="h-4 w-16" />
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="bz-card space-y-3 p-5 sm:p-6">
        <SkBox className="h-5 w-24" />
        <SkBox className="h-20 w-full" />
        <div className="flex justify-end">
          <SkBox className="h-11 w-28 rounded-full sm:h-10" />
        </div>
      </div>
    </SkPageShell>
  );
}
