import { SkBox } from '@/components/ui/skeletons/PageSkeleton';

/**
 * Structural skeletons for the platform-links pages (CLAUDE.md §40.10).
 * Shared by the route `loading.tsx` files and by the client components while
 * they resolve the remembered business (no wrong-business flash).
 * Wrapper (max-w-[1280px] + paddings + space-y-3) comes from the caller.
 */

/** PageHeader: title, and one line under it. */
function HeaderSkeleton({ titleWidth }: { titleWidth: string }) {
  return (
    <div className="mb-4 lg:mb-6">
      <SkBox className={`h-9 ${titleWidth} max-w-full`} />
      <SkBox className="mt-2 h-4 w-64 max-w-full" />
    </div>
  );
}

/** One platform: logo, name, one line. */
function RowSkeleton() {
  return (
    <div className="flex min-h-[64px] items-center gap-3.5 border-t border-pn-line py-3 first:border-t-0">
      <SkBox className="h-10 w-10 shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkBox className="h-4 w-28 max-w-full" />
        <SkBox className="h-3.5 w-52 max-w-full" />
      </div>
    </div>
  );
}

/**
 * Overview body: [business switch] + review pages, what a high rating opens,
 * platforms to add, contact links. `withTabs`: the switch every owner with
 * more than one business sees above the cards.
 */
export function PlatformsOverviewBodySkeleton({ withTabs = false }: { withTabs?: boolean } = {}) {
  return (
    <>
      {withTabs && <SkBox className="h-[50px] w-[234px] rounded-full sm:h-[42px]" />}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" aria-hidden="true">
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="mb-2 h-6 w-36" />
          {[0, 1, 2].map((i) => (
            <RowSkeleton key={i} />
          ))}
          <SkBox className="mt-3 h-3.5 w-64 max-w-full" />
        </div>
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="mb-4 h-6 w-44" />
          <SkBox className="h-4 w-56 max-w-full" />
          <SkBox className="mt-2.5 h-[42px] w-full rounded-full sm:w-52" />
          <SkBox className="mt-2.5 h-9 w-full" />
          <SkBox className="mt-6 h-4 w-40" />
          <SkBox className="mt-2.5 h-[46px] w-full rounded-full" />
        </div>
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="mb-4 h-6 w-36" />
          <div className="flex flex-wrap gap-2">
            {['w-36', 'w-32', 'w-24', 'w-36', 'w-28'].map((w, i) => (
              <SkBox key={i} className={`h-11 rounded-full ${w}`} />
            ))}
          </div>
        </div>
        <div className="bz-card p-5 sm:p-6">
          <SkBox className="mb-3 h-6 w-56 max-w-full" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex h-14 items-center gap-3.5 border-t border-pn-line first:border-t-0">
              <SkBox className="h-8 w-8 rounded-[8px]" />
              <SkBox className="h-4 w-24" />
            </div>
          ))}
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
          franchises, so the switch placeholder is shown by default. */}
      <PlatformsOverviewBodySkeleton withTabs />
    </>
  );
}

/** Provider page: breadcrumb, title, the one card (field, switch, last check). */
export function PlatformProviderSkeleton() {
  return (
    <>
      <div>
        <div className="mb-3 flex h-8 items-center">
          <SkBox className="h-3.5 w-40" />
        </div>
        <HeaderSkeleton titleWidth="w-48" />
      </div>
      <div className="bz-card p-5 sm:p-6" aria-hidden="true">
        <div className="max-w-[640px]">
          <SkBox className="h-4 w-40" />
          <SkBox className="mt-2.5 h-3.5 w-full max-w-[420px]" />
          <SkBox className="mt-2.5 h-[46px] w-full rounded-full" />
          <SkBox className="mt-3 h-4 w-60 max-w-full" />
          <SkBox className="mt-6 h-11 w-full" />
        </div>
      </div>
    </>
  );
}
