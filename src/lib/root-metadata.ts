import { OG_VERSION } from '@/lib/seo/og-version';
import type { Metadata, Viewport } from 'next';
import { SITE_URL } from '@/lib/site';
import { getSiteSettings } from '@/lib/site-settings';

/**
 * Site-wide metadata defaults shared by every root layout (see
 * src/components/root/RootHtml.tsx). Page-specific fields (canonical,
 * hreflang, og:url, twitter title) must come from each page: anything set
 * here is inherited by every page that omits it.
 */
export async function buildBaseMetadata(): Promise<Metadata> {
  const s = await getSiteSettings();
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: s.titleDefaultTr,
      template: s.titleTemplate,
    },
    description: s.descriptionTr,
    icons: siteIcons(s.faviconUrl),
    manifest: '/site.webmanifest?v=5',
    openGraph: {
      type: 'website',
      siteName: 'Buaze',
      locale: 'tr_TR',
      alternateLocale: ['en_US'],
      images: [
        {
          url: `/images/open-graph-tr.png?v=${OG_VERSION}`,
          width: 1200,
          height: 630,
          alt: 'Buaze',
          type: 'image/png',
        },
      ],
    },
    // Title / description / image are filled per page from its openGraph.
    twitter: {
      card: 'summary_large_image',
    },
    ...APP_METADATA,
  };
}

/**
 * Browser and home-screen icons. Browsers take the SVG; everything that
 * cannot (search result favicons, feed readers, iOS, older Android) gets a
 * raster file. `?v=` is the cache bust: these files are cached for a year.
 * All of them are drawn from public/favicon.svg.
 */
export function siteIcons(faviconUrl: string | null | undefined): Metadata['icons'] {
  return {
    icon: faviconUrl
      ? [{ url: faviconUrl }]
      : [
          { url: '/favicon.ico?v=5', sizes: '48x48' },
          { url: '/favicon.svg?v=5', type: 'image/svg+xml' },
          { url: '/icon-192.png?v=5', type: 'image/png', sizes: '192x192' },
        ],
    apple: [{ url: '/apple-touch-icon.png?v=5', sizes: '180x180', type: 'image/png' }],
  };
}

/**
 * Fields every root layout repeats: iOS "Add to Home Screen" chrome, no
 * auto-linked phone numbers (Safari would turn numeric stat tiles into
 * `tel:` links) and the Search Console ownership token.
 */
export const APP_METADATA = {
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Buaze',
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    google: 'FYUcNyiNfUTFfmZBl_Xqb_YCFqBpD-PcpHHiGDz_kZ0',
  },
} satisfies Metadata;

export const ROOT_VIEWPORT: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  // Enable safe-area-inset-* env vars on iOS (public survey sticky footer).
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#0A0A0A' },
  ],
};
