import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Tek yanıt: ad ve tarih, puan + cevaplar, not kartı. Sayfa sarmalayıcısıyla
 * aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={920} space={3}>
      <div className="mb-4 lg:mb-6">
        <SkBox className="mb-3 h-4 w-40" />
        <SkBox className="h-8 w-48 max-w-full" />
        <SkBox className="mt-2.5 h-4 w-40" />
      </div>

      <div className="bz-card p-5 sm:p-6">
        <SkBox className="h-10 w-28" />
        <SkBox className="mt-5 h-6 w-40" />
        <ul className="pn-list mt-2">
          {[0, 1, 2, 3, 4].map((i) => (
            <li key={i} className="flex items-start justify-between gap-4 py-3">
              <SkBox className="h-4 w-3/5" />
              <SkBox className="h-4 w-12 shrink-0" />
            </li>
          ))}
        </ul>
      </div>

      <div className="bz-card space-y-3 p-5 sm:p-6">
        <SkBox className="h-6 w-24" />
        <SkBox className="h-20 w-full" />
      </div>
    </SkPageShell>
  );
}
