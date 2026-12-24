import { GoogleProfileLoadingShell } from '@/components/dashboard/google/GoogleReviewsSkeleton';

/**
 * Google İşletme Profili: health card, rating goal, profile, reply feature. The
 * SAME shell the page uses as its Suspense fallback and the same body the
 * client draws while its business list resolves (CLS = 0, §40.10).
 */
export default function Loading() {
  return <GoogleProfileLoadingShell />;
}
