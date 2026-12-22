import type { Metadata } from 'next';
import type { SiteImageName } from '@/components/marketing/ritim/media';
import { ORGANIZATION_ID } from '@/lib/company-constants';
import { buildPageGraph, buildPageMetadata, howToNode, itemListNode, pageUrl } from './page';

/**
 * Metadata + JSON-LD for the /features hub and the feature pages
 * (spec D11 / D12), on top of the shared page helper (./page).
 *
 * Structured data describes only what the page shows: HowTo and FAQPage are
 * built from the same arrays the page renders, the organization is referenced
 * by @id (the locale layout declares it), and there is no hasOfferCatalog and
 * no rating markup. Every block goes out through `jsonLdString()`.
 */

export type FeatureLocale = 'tr' | 'en';

const HUB_LABEL = { tr: 'Özellikler', en: 'Features' } as const;

/** Path under /{locale}: '' = the /features hub, otherwise /features/{slug}. */
export function featurePath(slug: string): string {
  return slug ? `/features/${slug}` : '/features';
}

export function featureUrl(locale: FeatureLocale, slug: string): string {
  return pageUrl(locale, featurePath(slug));
}

export function buildFeatureMetadata({
  locale,
  slug,
  title,
  description,
}: {
  locale: FeatureLocale;
  /** '' for the hub. */
  slug: string;
  title: string;
  description: string;
}): Metadata {
  return buildPageMetadata({ locale, path: featurePath(slug), title, description });
}

export interface FeatureSchemaInput {
  locale: FeatureLocale;
  slug: string;
  /** Visible product name, e.g. "Pulse AI". */
  name: string;
  serviceType: string;
  /** Same meaning as the hero lead. */
  description: string;
  /** The visible "how it works" steps (rendered with id="step-N"). */
  steps: readonly { title: string; body: string }[];
  howToName: string;
  /** The visible FAQ. */
  faqs: readonly { q: string; a: string }[];
  photo?: SiteImageName;
}

/** WebPage + BreadcrumbList + Service + HowTo (visible steps) + FAQPage (visible FAQ). */
export function buildFeaturePageJsonLd(input: FeatureSchemaInput) {
  const { locale, slug, name, serviceType, description, steps, howToName, faqs, photo } = input;
  const path = featurePath(slug);
  const url = featureUrl(locale, slug);
  return buildPageGraph({
    locale,
    path,
    name,
    description,
    photo,
    crumbs: [{ name: HUB_LABEL[locale], path: featurePath('') }, { name }],
    faqs,
    mainEntityId: `${url}#service`,
    speakable: true,
    nodes: [
      {
        '@type': 'Service',
        '@id': `${url}#service`,
        name,
        serviceType,
        description,
        url,
        provider: { '@id': ORGANIZATION_ID },
      },
      ...(steps.length >= 2 ? [howToNode(locale, path, { name: howToName, steps })] : []),
    ],
  });
}

/** /features hub: CollectionPage + BreadcrumbList + ItemList of every surface + FAQPage. */
export function buildFeatureHubJsonLd({
  locale,
  name,
  description,
  listName,
  items,
  faqs = [],
  photo,
}: {
  locale: FeatureLocale;
  /** The page's H1. */
  name: string;
  description: string;
  listName: string;
  items: readonly { name: string; description: string; path: string }[];
  /** The visible FAQ. */
  faqs?: readonly { q: string; a: string }[];
  photo?: SiteImageName;
}) {
  const path = featurePath('');
  return buildPageGraph({
    locale,
    path,
    type: 'CollectionPage',
    name,
    description,
    photo,
    crumbs: [{ name: HUB_LABEL[locale] }],
    faqs,
    mainEntityId: `${pageUrl(locale, path)}#list`,
    nodes: [itemListNode(locale, path, listName, items)],
  });
}

/** Route guard for /[locale]/features/*: only tr and en render. */
export function isFeatureLocale(value: string): value is FeatureLocale {
  return value === 'tr' || value === 'en';
}
