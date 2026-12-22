import type { Metadata } from 'next';
import type { SiteImageName } from '@/components/marketing/ritim/media';
import type { Locale } from '@/lib/translations';
import { ORGANIZATION_ID } from '@/lib/company-constants';
import { buildPageGraph, buildPageMetadata, pageUrl } from '@/lib/seo/page';

/**
 * Metadata + JSON-LD for the /solutions pages (spec D11 / D12), on top of the
 * shared page helper (src/lib/seo/page.ts).
 *
 * Structured data describes only what the page shows: a breadcrumb with plain
 * names, one Service node whose provider is the site organization by `@id`,
 * and a FAQPage from the array the page renders. No HowTo on sector pages, no
 * hasOfferCatalog capability lists, no rating markup, no areaServed (the
 * product is used outside Türkiye too). Goes out through `jsonLdString()`.
 */

/** Path under /{locale}, e.g. "/solutions/hotels". */
export function solutionPath(slug: string): string {
  return `/solutions/${slug}`;
}

/** Absolute URL of a page under /solutions. */
export function solutionUrl(locale: Locale, slug: string): string {
  return pageUrl(locale, solutionPath(slug));
}

export function buildSolutionMetadata({
  locale,
  slug,
  title,
  description,
}: {
  locale: Locale;
  slug: string;
  title: string;
  description: string;
}): Metadata {
  return buildPageMetadata({ locale, path: solutionPath(slug), title, description });
}

interface SolutionSchemaArgs {
  locale: Locale;
  /** Full sector slug, e.g. "restaurants", "hotels". */
  slug: string;
  /** Plain sector name for the breadcrumb and the audience, e.g. "Oteller". */
  industryLabel: string;
  /** Descriptive service name (not a slogan), e.g. the page H1. */
  serviceName: string;
  /** Service description (usually the hero lead or the meta description). */
  description: string;
  /** The visible FAQ; emits a FAQPage node when non-empty. */
  faqs?: ReadonlyArray<{ q: string; a: string }>;
  photo?: SiteImageName;
}

/** WebPage + BreadcrumbList + Service (+ FAQPage) for a sector page. */
export function buildSolutionSchema({ locale, slug, industryLabel, serviceName, description, faqs = [], photo }: SolutionSchemaArgs) {
  const isTr = locale === 'tr';
  const url = solutionUrl(locale, slug);
  return buildPageGraph({
    locale,
    path: solutionPath(slug),
    name: serviceName,
    description,
    photo,
    crumbs: [{ name: isTr ? 'Çözümler' : 'Solutions', path: '/solutions' }, { name: industryLabel }],
    faqs,
    mainEntityId: `${url}#service`,
    // The lead under the H1 answers "how do I collect reviews here" on its own.
    extra: { speakable: { '@type': 'SpeakableSpecification', cssSelector: ['#solution-title', '.rt-bleed__text .rt-t-lead'] } },
    nodes: [
      {
        '@type': 'Service',
        '@id': `${url}#service`,
        name: serviceName,
        description,
        serviceType: isTr ? 'QR ile müşteri geri bildirimi ve yorum toplama yazılımı' : 'QR customer feedback and review collection software',
        provider: { '@id': ORGANIZATION_ID },
        audience: { '@type': 'BusinessAudience', audienceType: industryLabel },
        url,
        inLanguage: isTr ? 'tr-TR' : 'en-US',
      },
    ],
  });
}
