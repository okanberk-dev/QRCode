import { GoogleProfileLoadingShell } from '@/components/dashboard/google/GoogleReviewsSkeleton';

/**
 * Google İşletme Profili — header, the optional business status row, the
 * "Google işletme sağlığı" card, the profile grid and one reply row. The SAME
 * shell the page uses as its Suspense fallback and the same body the client
 * draws while its business list resolves; the wrapper is the page's own
 * `max-w-[1280px] px-4 sm:px-7 py-6 lg:pb-8 lg:pt-4 space-y-6` (CLS = 0, §40.10).
 */
export default function Loading() {
  return <GoogleProfileLoadingShell />;
}
