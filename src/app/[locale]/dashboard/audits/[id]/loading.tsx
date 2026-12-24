import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim detayı: başlık, solda yanıtlar ve maddeler, sağda paylaşım kartı
 * (telefonda üstte). Sayfa sarmalayıcısıyla aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 lg:mb-6">
        <SkBox className="mb-3 h-4 w-40" />
        <div className="flex items-center justify-between gap-4">
          <SkBox className="h-8 w-72 max-w-full" />
          <SkBox className="h-11 w-24 shrink-0 rounded-full" />
        </div>
        <SkBox className="mt-2.5 h-4 w-28" />
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <div className="bz-card space-y-4 p-5 sm:p-6 lg:order-2">
          <SkBox className="h-6 w-32" />
          <SkBox className="h-3.5 w-full" />
          <div className="flex gap-2">
            <SkBox className="h-11 flex-1 rounded-full" />
            <SkBox className="h-11 w-24 rounded-full" />
          </div>
          <div className="flex gap-2">
            <SkBox className="h-11 w-40 rounded-full" />
            <SkBox className="h-11 w-24 rounded-full" />
          </div>
          <SkBox className="h-[92px] w-[92px]" />
        </div>
        <div className="min-w-0 space-y-3 lg:order-1">
          {[0, 1].map((card) => (
            <div key={card} className="bz-card p-5 sm:p-6">
              <SkBox className="h-6 w-32" />
              <ul className="pn-list mt-3">
                {[0, 1, 2, 3].map((i) => (
                  <li key={i} className="space-y-2 py-3">
                    <SkBox className="h-4 w-2/3" />
                    <SkBox className="h-3.5 w-1/4" />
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
