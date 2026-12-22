import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Denetim Merkezi listesi: başlık, iki sekme, tek kartta denetim satırları.
 * Sayfa sarmalayıcısı (`max-w-[1440px] space-y-4`) ve satır yükseklikleri gerçek
 * sayfayla aynı (CLS=0, CLAUDE.md §40.10).
 */
export default function Loading() {
  return (
    <SkPageShell max={1440} space={4}>
      <div className="mb-5 flex flex-col justify-between gap-4 md:flex-row md:items-end lg:mb-6">
        <div className="min-w-0 flex-1">
          <SkBox className="h-8 w-56 max-w-full" />
          <SkBox className="mt-3 h-4 w-[460px] max-w-full" />
        </div>
        <SkBox className="h-11 w-40 rounded-full sm:h-9" />
      </div>

      <div className="flex gap-2">
        <SkBox className="h-11 w-36 rounded-full sm:h-10" />
        <SkBox className="h-11 w-36 rounded-full sm:h-10" />
      </div>

      <div className="bz-card px-5 py-2 sm:px-6">
        <ul className="pn-list">
          {[0, 1, 2].map((i) => (
            <li key={i} className="pn-list-row flex-wrap gap-y-3 !py-4 sm:flex-nowrap sm:!gap-6">
              <div className="min-w-0 basis-full space-y-2.5 sm:flex-1 sm:basis-0">
                <SkBox className="h-4 w-64 max-w-full" />
                <SkBox className="h-3.5 w-72 max-w-full" />
              </div>
              <SkBox className="h-6 w-20" />
              <div className="ml-auto flex items-center gap-2">
                <SkBox className="h-11 w-[132px] rounded-full sm:h-9" />
                <SkBox className="h-11 w-11 rounded-full sm:h-9 sm:w-9" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SkPageShell>
  );
}
