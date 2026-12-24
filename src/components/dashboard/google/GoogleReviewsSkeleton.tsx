import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Flat (animation-free) skeletons of the two Google pages, shared by the route
 * `loading.tsx` (server), the page's Suspense fallback and the client page
 * itself (while the business list resolves) so all three have IDENTICAL
 * geometry (CLS = 0, CLAUDE.md §40.10). No "use client": pure markup,
 * importable from both worlds.
 */

const CARD = 'bz-card p-5 sm:p-6';

function Rows({ count, className = '' }: { count: number; className?: string }) {
  return (
    <div className={`divide-y divide-pn-line ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="space-y-2 py-3.5">
          <SkBox className="h-4 w-2/3 max-w-[260px]" />
          <SkBox className="h-3.5 w-full max-w-[420px]" />
        </div>
      ))}
    </div>
  );
}

/** Rating card, checklist and reviews (used alone as the in-page loading state). */
export function PlacesProfileSkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_380px]" aria-hidden="true">
      <div className={`${CARD} lg:col-start-1 lg:row-start-1`}>
        <SkBox className="h-6 w-56 max-w-full" />
        <SkBox className="mt-2 h-4 w-72 max-w-full" />
        <SkBox className="mt-5 h-10 w-44" />
        <SkBox className="mt-5 h-4 w-64 max-w-full" />
      </div>
      <div className={`${CARD} lg:col-start-2 lg:row-span-2 lg:row-start-1`}>
        <SkBox className="h-6 w-40" />
        <Rows count={6} className="mt-4" />
      </div>
      <div className={`${CARD} lg:col-start-1 lg:row-start-2`}>
        <SkBox className="h-6 w-52 max-w-full" />
        <Rows count={3} className="mt-4" />
      </div>
    </div>
  );
}

/** The "Google işletme sağlığı" card: score, fixes, what the score is made of. */
export function GoogleHealthSkeleton() {
  return (
    <div className={CARD} aria-hidden="true">
      <div className="grid gap-x-12 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div>
          <SkBox className="h-6 w-52 max-w-full" />
          <SkBox className="mt-4 h-10 w-32" />
          <Rows count={3} className="mt-4 max-lg:hidden" />
        </div>
        <div className="max-lg:mt-6">
          <SkBox className="h-5 w-32" />
          <Rows count={3} className="mt-1" />
        </div>
        <Rows count={3} className="mt-4 lg:hidden" />
      </div>
    </div>
  );
}

/** The rating goal: title, one line, five choices. */
export function GoalSkeleton() {
  return (
    <div className={CARD} aria-hidden="true">
      <SkBox className="h-6 w-48 max-w-full" />
      <SkBox className="mt-2 h-4 w-80 max-w-full" />
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <SkBox key={i} className="h-[68px] rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}

/** The reply feature while it is not set up: one title, one sentence, one button. */
export function ReplyRowSkeleton() {
  return (
    <div className={CARD} aria-hidden="true">
      <SkBox className="h-6 w-64 max-w-full" />
      <SkBox className="mt-2 h-4 w-full max-w-xl" />
      <SkBox className="mt-5 h-11 w-48 rounded-full" />
    </div>
  );
}

/** Everything under the page head. */
export function GoogleReviewsBodySkeleton({ withHealth = false }: { /** Google İşletme Profili. */ withHealth?: boolean }) {
  return (
    <>
      {withHealth && <GoogleHealthSkeleton />}
      {withHealth && <GoalSkeleton />}
      <PlacesProfileSkeleton />
      <ReplyRowSkeleton />
    </>
  );
}

const PAGE = 'mx-auto w-full max-w-[1280px] px-4 pb-6 pt-5 sm:px-7 lg:pb-8 lg:pt-4';

/** Complete skeleton of Yorumlar → Google yorumları (route loading + Suspense fallback). */
export function GoogleReviewsLoadingShell() {
  return (
    <div className={PAGE}>
      <div className="mb-4 lg:mb-6" aria-hidden="true">
        <div className="flex h-[50px] items-center gap-3 sm:h-11">
          <SkBox className="h-8 w-28 lg:w-36" />
          <SkBox className="h-[42px] w-[140px] rounded-full md:w-[310px]" />
        </div>
      </div>
      <div className="space-y-3">
        <GoogleReviewsBodySkeleton />
      </div>
    </div>
  );
}

/** Complete skeleton of Google İşletme Profili. */
export function GoogleProfileLoadingShell() {
  return (
    <div className={PAGE}>
      <div className="mb-4 lg:mb-6" aria-hidden="true">
        <SkBox className="h-8 w-64 max-w-full" />
        <SkBox className="mt-2 h-4 w-80 max-w-full max-sm:hidden" />
      </div>
      <div className="space-y-3">
        <GoogleReviewsBodySkeleton withHealth />
      </div>
    </div>
  );
}
