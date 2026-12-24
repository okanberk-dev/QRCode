import { SkBox, SkPageHeader } from '@/components/ui/skeletons/PageSkeleton';

/** Kılavuz skeleton: title, search field and the two columns of task lists (CLAUDE.md §40.10). */
function CardSkeleton({ rows }: { rows: number }) {
  return (
    <div className="bz-card p-5 sm:p-6">
      <SkBox className="h-6 w-40" />
      <ul className="pn-list mt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <li key={i} className="py-3">
            <SkBox className="h-4 w-52 max-w-full" />
            <SkBox className="mt-2 h-3.5 w-full" />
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
      <SkBox className="h-12 w-full rounded-full" />
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <div className="grid gap-3">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={3} />
        </div>
        <div className="grid gap-3">
          <CardSkeleton rows={4} />
          <CardSkeleton rows={4} />
        </div>
      </div>
    </div>
  );
}
