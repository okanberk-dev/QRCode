import { SkPageShell } from '@/components/ui/skeletons/PageSkeleton';
import { PlatformProviderSkeleton } from '@/components/dashboard/platforms/PlatformSkeletons';

/**
 * Platform provider page — breadcrumb + header + the one link card. Mirrors page.tsx (max-w-[1280px], space-y-3). (CLAUDE.md §40.10)
 */
export default function Loading() {
  return (
    <SkPageShell max={1280} space={3}>
      <PlatformProviderSkeleton />
    </SkPageShell>
  );
}
