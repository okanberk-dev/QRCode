import type { Metadata } from 'next';
import { SITE_URL } from '@/lib/site';
import { ORGANIZATION_ID, WEBSITE_ID } from '@/lib/company-constants';
import { siteImage, type SiteImageName } from '@/components/marketing/ritim/media';
import PAGE_DATES from './page-dates.generated.json';
import { OG_VERSION } from './og-version';
import OG_IMAGES from './og-images.generated.json';

/**
 * One source for what a marketing page tells search and answer engines
 * (CLAUDE.md §35): the metadata, the breadcrumb, the page node with its
 * picture and its real change date. Pages pass their copy; everything that
 * must be the same everywhere (canonical host, hreflang, ids) lives here.
 *
 * `path` is the path under /{locale}: '' for the homepage, '/pricing',
 * '/features/menu'. Emit graphs through `jsonLdString()`.
 */
export type PageLocale = 'tr' | 'en';

const IN_LANGUAGE = { tr: 'tr-TR', en: 'en-US' } as const;
const HOME_LABEL = { tr: 'Ana sayfa', en: 'Home' } as const;

export function pageUrl(locale: PageLocale, path = ''): string {
  return `${SITE_URL}/${locale}${path}`;
}

/** Date of the last content change (scripts/generate-page-facts.mjs, from git). */
export function pageDate(path: string): string | undefined {
  return (PAGE_DATES as Record<string, string>)[path.replace(/^\//, '')];
}

/** The page's share picture, or the site-wide one (scripts/generate-og-images.mjs). */
export function ogImage(locale: PageLocale, path: string): { url: string; width: number; height: number } {
  const key = path.replace(/^\//, '').replace(/\//g, '-') || 'home';
  const own = (OG_IMAGES as string[]).includes(key);
  return { url: `${own ? `/images/og/${locale}/${key}.jpg` : `/images/open-graph-${locale}.png`}?v=${OG_VERSION}`, width: 1200, height: 630 };
}

const MAX_TITLE_WITH_BRAND = 52;

export function buildPageMetadata({
  locale,
  path,
  title,
  description,
  absoluteTitle = false,
}: {
  locale: PageLocale;
  path: string;
  /**
   * ≤ 52 characters: the layout template appends " | Buaze". A longer title
   * keeps its own words and goes out without the suffix, so search results do
   * not cut it.
   */
  title: string;
  /** 120–160 characters. */
  description: string;
  /** Use the title as it is, without the " | Buaze" suffix. */
  absoluteTitle?: boolean;
}): Metadata {
  return {
    title: absoluteTitle || title.length > MAX_TITLE_WITH_BRAND ? { absolute: title } : title,
    description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: { tr: `/tr${path}`, en: `/en${path}`, 'x-default': `/tr${path}` },
    },
    // A page-level openGraph replaces the layout's whole object, so every
    // field is repeated. X falls back to these (the layout keeps the card).
    openGraph: {
      type: 'website',
      siteName: 'Buaze',
      locale: locale === 'tr' ? 'tr_TR' : 'en_US',
      alternateLocale: [locale === 'tr' ? 'en_US' : 'tr_TR'],
      url: pageUrl(locale, path),
      title,
      description,
      images: [{ ...ogImage(locale, path), alt: title }],
    },
  };
}

export interface PageCrumb {
  name: string;
  /** Path under /{locale}; left out for the current page. */
  path?: string;
}

export function breadcrumbNode(locale: PageLocale, path: string, crumbs: readonly PageCrumb[]) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl(locale, path)}#breadcrumb`,
    itemListElement: [{ name: HOME_LABEL[locale], path: '' } as PageCrumb, ...crumbs].map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: pageUrl(locale, crumb.path ?? path),
    })),
  };
}

/** FAQPage from the same array the page renders. */
export function faqNode(locale: PageLocale, path: string, faqs: readonly { q: string; a: string }[]) {
  return {
    '@type': 'FAQPage',
    '@id': `${pageUrl(locale, path)}#faq`,
    inLanguage: IN_LANGUAGE[locale],
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
}

/**
 * HowTo from the visible steps. Each step is rendered with id="step-N";
 * a page whose steps sit in one section passes that section's `anchor`.
 */
export function howToNode(
  locale: PageLocale,
  path: string,
  {
    name,
    description,
    steps,
    anchor,
  }: { name: string; description?: string; steps: readonly { title: string; body: string }[]; anchor?: string },
) {
  const url = pageUrl(locale, path);
  return {
    '@type': 'HowTo',
    '@id': `${url}#howto`,
    name,
    ...(description ? { description } : {}),
    inLanguage: IN_LANGUAGE[locale],
    step: steps.map((step, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: step.title,
      text: step.body,
      url: `${url}#${anchor ?? `step-${i + 1}`}`,
    })),
  };
}

/** ItemList of internal pages. */
export function itemListNode(locale: PageLocale, path: string, name: string, items: readonly { name: string; path: string; description?: string }[]) {
  const url = pageUrl(locale, path);
  return {
    '@type': 'ItemList',
    '@id': `${url}#list`,
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      ...(item.description ? { description: item.description } : {}),
      url: pageUrl(locale, item.path),
    })),
  };
}

export interface PageGraphInput {
  locale: PageLocale;
  path: string;
  /** The page title (H1). */
  name: string;
  description: string;
  type?: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';
  /** Hero picture → primaryImageOfPage. */
  photo?: SiteImageName;
  /** Trail after the homepage, current page last. Left out on the homepage. */
  crumbs?: readonly PageCrumb[];
  /** The visible FAQ. */
  faqs?: readonly { q: string; a: string }[];
  /** Page-specific nodes (Service, HowTo, ItemList, …). */
  nodes?: readonly object[];
  /** @id of the node the page is mainly about, e.g. `${url}#service`. */
  mainEntityId?: string;
  /** True where the page opens with a short answer (`.rt-answer__short`). */
  speakable?: boolean;
  /** Extra fields for the page node. */
  extra?: object;
}

export function buildPageGraph({
  locale,
  path,
  name,
  description,
  type = 'WebPage',
  photo,
  crumbs,
  faqs = [],
  nodes = [],
  mainEntityId,
  speakable = false,
  extra,
}: PageGraphInput) {
  const url = pageUrl(locale, path);
  const image = photo ? siteImage(photo, locale) : null;
  const dateModified = pageDate(path);
  const graph: object[] = [
    {
      '@type': type,
      '@id': `${url}#webpage`,
      url,
      name,
      description,
      inLanguage: IN_LANGUAGE[locale],
      isPartOf: { '@id': WEBSITE_ID },
      publisher: { '@id': ORGANIZATION_ID },
      ...(dateModified ? { dateModified } : {}),
      ...(crumbs ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
      ...(image
        ? {
            primaryImageOfPage: {
              '@type': 'ImageObject',
              url: `${SITE_URL}${image.src}`,
              width: image.width,
              height: image.height,
              caption: image.alt,
            },
          }
        : {}),
      ...(mainEntityId ? { mainEntity: { '@id': mainEntityId } } : {}),
      ...(speakable ? { speakable: { '@type': 'SpeakableSpecification', cssSelector: ['h1', '.rt-answer__short'] } } : {}),
      ...extra,
    },
  ];
  if (crumbs) graph.push(breadcrumbNode(locale, path, crumbs));
  graph.push(...nodes);
  if (faqs.length > 0) graph.push(faqNode(locale, path, faqs));
  return { '@context': 'https://schema.org', '@graph': graph };
}
