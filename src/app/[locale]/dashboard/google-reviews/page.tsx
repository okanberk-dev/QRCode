import { Suspense } from 'react';
import type { Locale } from '@/lib/translations';
import { GoogleReviewsLoadingShell } from '@/components/dashboard/google/GoogleReviewsSkeleton';
import { GoogleReviewsClient } from '@/components/dashboard/google/GoogleReviewsClient';
import { loadGooglePageData } from '@/components/dashboard/google/google-page-data';

export const dynamic = 'force-dynamic';

/**
 * Google Reviews page (Yorumlar → Google yorumları). The server reads the
 * owner's businesses (and whether they may write and whether Places search is
 * set up) so the client can start the profile request the moment it has
 * resolved the remembered business, instead of first fetching the list; it
 * also prepares the reply status + first inbox page (§56). The same loader
 * feeds the Google İşletme Profili page (`loadGooglePageData`).
 */
export default async function GoogleReviewsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = rawLocale === 'en' ? 'en' : 'tr';
  const data = await loadGooglePageData(await searchParams, 'GoogleReviewsPage');

  return (
    <Suspense
      fallback={
        <GoogleReviewsLoadingShell
          withSwitcher={data.initialRestaurants === undefined || data.initialRestaurants.length > 1}
          withSummary={data.placesConfigured !== false}
        />
      }
    >
      <GoogleReviewsClient
        locale={locale}
        initialRestaurants={data.initialRestaurants}
        canWrite={data.canWrite}
        placesConfigured={data.placesConfigured}
        initialGoogle={data.initialGoogle}
      />
    </Suspense>
  );
}
