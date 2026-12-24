import { MetadataRoute } from 'next';
import { SITE_URL, SITE_HOST } from '@/lib/site';

const PRIVATE_PATHS = [
  '/admin/',
  '/api/',
  '/billing/',
  '/r/',
  // Loyalty join + card pages (CLAUDE.md §60): per-business, card links are secrets.
  '/l/',
  // Buaze customer account (CLAUDE.md §61).
  '/hesap',
  // Staff check-in pages (CLAUDE.md §68): the door code is in the address.
  '/mesai/',
  '/personel',
  '/tr/dashboard/',
  '/en/dashboard/',
  // /tr/auth/ and /en/auth/ are NOT disallowed on purpose: the auth pages
  // carry <meta name="robots" content="noindex">, and Google can only see a
  // noindex on a page it is allowed to crawl. Every marketing page links to
  // them (rel="nofollow").
  '/tr/onboarding',
  '/en/onboarding',
  '/tr/accept-invite',
  '/en/accept-invite',
  '/*/dashboard/',
  '/*/onboarding',
  '/*/accept-invite',
  // Query strings that only filter: `?cat=` self-canonicalises to /blog and
  // `?q=` only works on the noindex help search.
  '/*?q=',
  '/*?cat=',
];

/**
 * Crawlers of AI assistants and AI search. The `*` group already allows them;
 * they are named so the permission is explicit (some of them read only a
 * group with their own name) and so a change to it is a visible decision.
 * No Crawl-delay: the pages are static and served from cache.
 */
const AI_CRAWLERS = [
  // OpenAI
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  // Anthropic
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  // Perplexity
  'PerplexityBot',
  'Perplexity-User',
  // Google, Apple, Microsoft, Amazon, Meta (AI use of pages they crawl)
  'Google-Extended',
  'Applebot',
  'Applebot-Extended',
  'bingbot',
  'Amazonbot',
  'Meta-ExternalAgent',
  'Meta-ExternalFetcher',
  // Others
  'MistralAI-User',
  'DuckAssistBot',
  'YouBot',
  'cohere-ai',
  'CCBot',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
      // A crawler with its own group ignores `*`, so the private paths repeat.
      { userAgent: AI_CRAWLERS, allow: '/', disallow: PRIVATE_PATHS },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_HOST,
  };
}
