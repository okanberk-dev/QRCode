import { Suspense } from 'react';
import type { Metadata } from 'next';
import type { Locale } from '@/lib/translations';
import { GoogleProfileLoadingShell } from '@/components/dashboard/google/GoogleReviewsSkeleton';
import { GoogleReviewsClient } from '@/components/dashboard/google/GoogleReviewsClient';
import { loadGooglePageData } from '@/components/dashboard/google/google-page-data';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: Locale }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: locale === 'en' ? 'Google Business Profile' : 'Google İşletme Profili' };
}

/**
 * Google İşletme Profili — the business's Google profile in one place:
 * "Google işletme sağlığı" (score for everyone, AI analysis with the AI
 * analytics module), the live Places profile (rating, reviews, checklist,
 * picker when not linked) and the reply section. Same server data and client
 * as the Google reviews page (`variant="profile"`).
 */
export default async function GoogleProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: rawLocale } = await params;
  const locale: Locale = rawLocale === 'en' ? 'en' : 'tr';
  const data = await loadGooglePageData(await searchParams, 'GoogleProfilePage');

  return (
    <Suspense
      fallback={
        <GoogleProfileLoadingShell
          withSwitcher={data.initialRestaurants === undefined || data.initialRestaurants.length > 1}
          withSummary={data.placesConfigured !== false}
        />
      }
    >
      <GoogleReviewsClient
        variant="profile"
        locale={locale}
        initialRestaurants={data.initialRestaurants}
        canWrite={data.canWrite}
        placesConfigured={data.placesConfigured}
        initialGoogle={data.initialGoogle}
      />
    </Suspense>
  );
}
