import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim Merkezi listesi: başlık ve tek kartta satırlar. Sayfa sarmalayıcısı ve
 * satır yükseklikleri gerçek sayfayla aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <div className="mb-4 flex items-center justify-between gap-4 lg:mb-6">
        <div className="min-w-0 flex-1">
          <SkBox className="h-8 w-56 max-w-full" />
          <SkBox className="mt-2.5 h-4 w-[460px] max-w-full max-sm:hidden" />
        </div>
        <SkBox className="h-11 w-32 shrink-0 rounded-full" />
      </div>

      <div className="bz-card p-5 sm:p-6">
        <SkBox className="h-6 w-64 max-w-full" />
        <ul className="pn-list mt-3">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 space-y-2">
                <SkBox className="h-4 w-56 max-w-full" />
                <SkBox className="h-3.5 w-40 max-w-full" />
              </div>
              <SkBox className="h-10 w-24 shrink-0 rounded-full" />
            </li>
          ))}
        </ul>
      </div>
    </SkPageShell>
  );
}
