import { SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { PlatformsOverviewSkeleton } from '@/components/dashboard/platforms/PlatformSkeletons';

/**
 * Owner platform links: header, business switch, review pages, routing,
 * platforms to add, contact links. Mirrors page.tsx
 * (max-w-[1280px], space-y-3). (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <PlatformsOverviewSkeleton />
    </SkPageShell>
  );
}
