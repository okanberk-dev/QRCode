import { SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { PlatformsOverviewSkeleton } from '@/components/dashboard/platforms/PlatformSkeletons';

/**
 * Owner platform links: header, view tabs, connected platforms + tiles on
 * the left, routing + contact links on the right. Mirrors page.tsx
 * (max-w-[1280px], space-y-5; cards 10px apart). (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280}>
      <PlatformsOverviewSkeleton />
    </SkPageShell>
  );
}
