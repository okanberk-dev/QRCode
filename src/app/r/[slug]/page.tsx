import { OG_VERSION } from '@/lib/seo/og-version';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { loadPublicRestaurant } from '@/lib/public-restaurant';
import { detectLocaleFromAcceptLanguage, type Locale } from '@/lib/translations';
import ReviewClient from './ReviewClient';
import { parseReviewLocale } from './review-locale';

/**
 * The customer's review page. The business is read here, before anything is
 * sent: an address that does not exist is a real 404, and the name is in the
 * tab and in the preview of a shared link.
 */
export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ hl?: string | string[] }>;
}

/** `?hl=` (the customer's own choice), else the browser's first language. */
async function localeOf(searchParams: PageProps['searchParams']): Promise<Locale> {
  const { hl } = await searchParams;
  const chosen = parseReviewLocale(typeof hl === 'string' ? hl : null);
  return chosen ?? detectLocaleFromAcceptLanguage((await headers()).get('accept-language'));
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const restaurant = await loadPublicRestaurant(slug);
  // The 404 takes its title from ../not-found.tsx.
  if (!restaurant) return {};
  const isEn = (await localeOf(searchParams)) === 'en';
  const title = isEn ? `Rate your visit to ${restaurant.name}` : `${restaurant.name}: deneyimini puanla`;
  const description = isEn
    ? `Tell ${restaurant.name} how your visit was. It takes a few seconds.`
    : `${restaurant.name} için puanını ver. Birkaç saniye sürer.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: 'Buaze',
      locale: isEn ? 'en_US' : 'tr_TR',
      images: [{ url: `/images/open-graph-rating-${isEn ? 'en' : 'tr'}.jpg?v=${OG_VERSION}`, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function ReviewPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const restaurant = await loadPublicRestaurant(slug);
  if (!restaurant) notFound();
  return <ReviewClient restaurant={restaurant} initialLocale={await localeOf(searchParams)} />;
}
