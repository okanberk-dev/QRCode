import { GoogleReviewsLoadingShell } from '@/components/dashboard/google/GoogleReviewsSkeleton';

/**
 * Google reviews: the SAME shell the page uses as its Suspense fallback, and
 * the body is the SAME component the client page renders while its business
 * list resolves, so loading → loaded does not move anything (CLS = 0,
 * CLAUDE.md §40.10). Flat boxes only, no spinner.
 */
export default function Loading() {
  return <GoogleReviewsLoadingShell />;
}
