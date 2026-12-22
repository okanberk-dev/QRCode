import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Structural skeletons for the platform-links pages (CLAUDE.md §40.10).
 * Shared by the route `loading.tsx` files and by the client components while
 * they resolve the remembered business (no wrong-business flash).
 * Wrapper (max-w-[1280px] + paddings + space-y-5) comes from the caller.
 * The placeholders use the same `bz-card` boxes as the real cards, so the
 * Pano 10px card grid and the phone colours match the loaded page.
 */

/** Breadcrumb line over the title of a platform's own page. */
export function PlatformBackLinkSkeleton() {
  return (
    <div className="mb-3 flex h-8 items-center">
      <SkBox className="h-3 w-40" />
    </div>
  );
}

/** PageHeader: title + one description line. */
function HeaderSkeleton({ titleWidth }: { titleWidth: string }) {
  return (
    <div className="mb-5 space-y-3 lg:mb-6">
      <SkBox className={`h-8 ${titleWidth} max-w-full`} />
      <SkBox className="h-4 w-80 max-w-full" />
    </div>
  );
}

/** Card header: title + grey sub line (+ an optional action pill). */
function CardHeaderSkeleton({ withAction = false, withSub = true }: { withAction?: boolean; withSub?: boolean }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:mb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <SkBox className="h-6 w-48 max-w-full rounded-full" />
        {withSub && <SkBox className="h-3 w-56 max-w-full rounded-full" />}
      </div>
      {withAction && <SkBox className="h-11 w-full rounded-full sm:w-44" />}
    </div>
  );
}

/** Connected platform: logo + name/status + customer count + open button. */
function RowSkeleton() {
  return (
    <div className="flex items-center gap-4 border-t border-pn-line py-3.5 first:border-t-0">
      <SkBox className="h-10 w-10 shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkBox className="h-4 w-28 max-w-full rounded-full" />
        <SkBox className="h-3 w-52 max-w-full rounded-full" />
      </div>
      <SkBox className="hidden h-8 w-20 rounded-[10px] sm:block" />
      <SkBox className="h-10 w-10 shrink-0 rounded-full" />
    </div>
  );
}

/**
 * Overview body: [view tabs] + connected platforms + addable tiles on the
 * left, routing + contact links on the right. `withTabs` — the business /
 * "Tüm işletmeler" tabs every multi-business owner sees above the cards
 * (without it the content jumped down on load).
 */
export function PlatformsOverviewBodySkeleton({ withTabs = false }: { withTabs?: boolean } = {}) {
  return (
    <>
      {withTabs && (
        <div className="flex gap-2" aria-hidden="true">
          <SkBox className="h-10 w-28 rounded-full" />
          <SkBox className="h-10 w-40 rounded-full" />
        </div>
      )}
      <div className="grid items-start gap-2.5 lg:grid-cols-[minmax(0,1fr)_340px]" aria-hidden="true">
        <div className="grid min-w-0 gap-2.5">
          <div className="bz-card p-5 sm:p-6">
            <CardHeaderSkeleton withAction />
            {Array.from({ length: 2 }).map((_, index) => (
              <RowSkeleton key={index} />
            ))}
            <div className="mt-2 space-y-2 border-t border-pn-line pt-4">
              <SkBox className="h-3 w-full rounded-full" />
              <SkBox className="h-3 w-2/3 rounded-full" />
            </div>
          </div>
          <div className="bz-card p-5 sm:p-6">
            <CardHeaderSkeleton />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 6 }).map((_, index) => (
                <SkBox key={index} className="h-[104px] rounded-[18px]" />
              ))}
            </div>
          </div>
        </div>
        <div className="grid min-w-0 gap-2.5">
          <div className="bz-card p-5 sm:p-6">
            <CardHeaderSkeleton withSub={false} />
            <SkBox className="h-4 w-44 rounded-full" />
            <div className="mt-3 grid gap-2">
              <SkBox className="h-[52px] rounded-[16px]" />
              <SkBox className="h-[52px] rounded-[16px]" />
            </div>
            <SkBox className="mt-3 h-10 w-full rounded-[10px]" />
            <SkBox className="mt-6 h-4 w-44 rounded-full" />
            <div className="mt-3 flex flex-wrap gap-2">
              <SkBox className="h-11 w-32 rounded-full" />
              <SkBox className="h-11 w-28 rounded-full" />
            </div>
          </div>
          <div className="bz-card p-5 sm:p-6">
            <CardHeaderSkeleton />
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex h-[60px] items-center gap-3.5 border-t border-pn-line first:border-t-0">
                <SkBox className="h-[34px] w-[34px] rounded-[10px]" />
                <SkBox className="h-4 w-24 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** Overview: header + body. */
export function PlatformsOverviewSkeleton() {
  return (
    <>
      <HeaderSkeleton titleWidth="w-60" />
      {/* Route loading can't know the business count; the panel is built for
          franchises, so the tabs placeholder is shown by default. */}
      <PlatformsOverviewBodySkeleton withTabs />
    </>
  );
}

/** Provider page body: link card (header + field + switch row + buttons) + routing card. */
export function PlatformProviderBodySkeleton() {
  return (
    <div className="space-y-2.5" aria-hidden="true">
      <div className="bz-card p-5 sm:p-6">
        <CardHeaderSkeleton />
        <div className="space-y-4">
          <div className="space-y-2">
            <SkBox className="h-4 w-40 rounded-full" />
            <SkBox className="h-3 w-full max-w-[520px] rounded-full" />
            <SkBox className="h-[46px] w-full rounded-full" />
          </div>
          <SkBox className="h-[60px] w-full rounded-[18px]" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <SkBox className="h-11 w-full rounded-full sm:w-28" />
            <SkBox className="h-11 w-full rounded-full sm:w-32" />
            <SkBox className="h-11 w-full rounded-full sm:w-24" />
          </div>
        </div>
      </div>
      <div className="bz-card p-5 sm:p-6">
        <CardHeaderSkeleton />
        <SkBox className="h-4 w-72 max-w-full rounded-full" />
      </div>
    </div>
  );
}

export function PlatformProviderSkeleton() {
  return (
    <>
      <div>
        <PlatformBackLinkSkeleton />
        <HeaderSkeleton titleWidth="w-48" />
      </div>
      <PlatformProviderBodySkeleton />
    </>
  );
}
