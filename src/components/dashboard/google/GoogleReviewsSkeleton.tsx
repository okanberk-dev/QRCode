import { SkBox, SkPageShell } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Flat (animation-free) skeletons of the two Google pages, shared by the
 * route `loading.tsx` (server), the pages' Suspense fallback and the client
 * itself so all of them have the same geometry (CLAUDE.md §40.10). No
 * "use client": pure markup, importable from both worlds.
 *
 * - Google İşletme Profili: header, business card + checklist, health card.
 * - Yorumlar → Google yorumları: header, source switch, one strip, one card.
 */

/** Business card + checklist (Google İşletme Profili). */
export function BusinessProfileSkeleton() {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]" aria-hidden="true">
      <div className="bz-card p-5 sm:p-6">
        <SkBox className="h-6 w-48 max-w-full" />
        <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:justify-between">
          <div className="space-y-2">
            <SkBox className="h-6 w-56 max-w-full" />
            <SkBox className="h-4 w-72 max-w-full" />
          </div>
          <SkBox className="h-12 w-40" />
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <SkBox className="h-11 w-32 rounded-full" />
          <SkBox className="h-11 w-40 rounded-full" />
        </div>
        <div className="mt-5 space-y-2 border-t border-pn-line pt-5">
          <SkBox className="h-5 w-32" />
          <SkBox className="h-4 w-full max-w-md" />
        </div>
        <SkBox className="mt-8 h-4 w-56 max-w-full" />
      </div>
      <div className="bz-card space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <SkBox className="h-6 w-32" />
          <SkBox className="h-4 w-16" />
        </div>
        <SkBox className="h-1.5 w-full" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <SkBox className="h-6 w-6 shrink-0 rounded-full" />
            <SkBox className="h-4 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The one-line rating (Yorumlar → Google yorumları). */
export function RatingStripSkeleton() {
  return (
    <div className="bz-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6" aria-hidden="true">
      <div className="flex items-center gap-4">
        <SkBox className="h-10 w-16" />
        <div className="space-y-2">
          <SkBox className="h-4 w-24" />
          <SkBox className="h-4 w-32" />
        </div>
      </div>
      <SkBox className="h-10 w-40" />
    </div>
  );
}

/**
 * The "Google işletme sağlığı" card (Google İşletme Profili page): header,
 * score, three pillar tiles, recommendation rows and the AI button. Mirrors
 * `GoogleHealthCard`'s loaded layout.
 */
export function GoogleHealthSkeleton() {
  return (
    <div className="bz-card space-y-5 p-5 sm:p-6" aria-hidden="true">
      <div className="flex items-start gap-3">
        <SkBox className="h-11 w-11 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <SkBox className="h-6 w-56 max-w-full" />
          <SkBox className="h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="flex items-end gap-3">
        <SkBox className="h-12 w-24" />
        <SkBox className="h-6 w-20 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <SkBox key={i} className="h-[76px] rounded-[16px]" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <SkBox key={i} className="h-16 rounded-[16px]" />
        ))}
      </div>
      <SkBox className="h-11 w-44 rounded-full" />
    </div>
  );
}

/** The page header: title + description (box heights follow `PageHeader`). */
function GoogleHeaderSkeleton() {
  return (
    <div className="mb-5" aria-hidden="true">
      <SkBox className="mt-1 h-[26px] w-56 max-w-full lg:h-[33px]" />
      <SkBox className="mt-2 h-[18px] w-80 max-w-full sm:h-5" />
    </div>
  );
}

/** Everything under the header of the reviews page: rating strip + one card. */
export function GoogleReviewsBodySkeleton() {
  return (
    <>
      <RatingStripSkeleton />
      <div className="bz-card space-y-3 p-5 sm:p-6" aria-hidden="true">
        <SkBox className="h-6 w-64 max-w-full" />
        <SkBox className="h-4 w-full max-w-2xl" />
        <SkBox className="h-11 w-48 rounded-full" />
      </div>
    </>
  );
}

/** Everything under the header of the Google İşletme Profili page. */
export function GoogleProfileBodySkeleton() {
  return (
    <>
      <BusinessProfileSkeleton />
      <GoogleHealthSkeleton />
    </>
  );
}

/** Yorumlar → Google yorumları (route `loading.tsx` + Suspense fallback). */
export function GoogleReviewsLoadingShell() {
  return (
    <SkPageShell max={1280} space={6}>
      <div aria-hidden="true">
        <GoogleHeaderSkeleton />
        <SkBox className="h-12 w-80 max-w-full rounded-full" />
      </div>
      <GoogleReviewsBodySkeleton />
    </SkPageShell>
  );
}

/** Google İşletme Profili (route `loading.tsx` + Suspense fallback). */
export function GoogleProfileLoadingShell() {
  return (
    <SkPageShell max={1280} space={6}>
      <GoogleHeaderSkeleton />
      <GoogleProfileBodySkeleton />
    </SkPageShell>
  );
}
