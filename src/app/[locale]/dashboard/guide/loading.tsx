import { SkBox, SkPageHeader } from '@/components/ui/skeletons/PageSkeleton';

/** Kılavuz skeleton: title, search field and the two columns of task cards (CLAUDE.md §40.10). */
function CardSkeleton({ rows }: { rows: number }) {
  return (
    <div className="bz-card p-5 sm:p-6">
      <SkBox className="h-6 w-40" />
      <ul className="pn-list mt-2">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="pn-list-row !items-start !py-4">
            <SkBox className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkBox className="h-4 w-52 max-w-full" />
              <SkBox className="h-3.5 w-full" />
              <SkBox className="h-3.5 w-3/4" />
            </div>
            <SkBox className="h-9 w-11 shrink-0 rounded-full sm:w-24" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Loading() {
  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-7 lg:pb-8 lg:pt-4">
      <SkPageHeader withDescription={false} titleWidth="w-32" />
      <SkBox className="h-14 w-full rounded-full" />
      <div className="mt-2.5 grid items-start gap-2.5 lg:grid-cols-2">
        <div className="grid gap-2.5">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
        </div>
        <div className="grid gap-2.5">
          <CardSkeleton rows={3} />
          <CardSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}
