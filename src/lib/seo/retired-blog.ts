/**
 * Blog addresses that next.config.ts redirects (301) to a newer slug. Their
 * old rows can still be active in the database, so every list of posts (blog
 * index, related posts, RSS, sitemap, llms-full.txt) leaves them out: a link
 * to a redirect wastes a crawl and shows the same article twice.
 * tests/retired-blog.test.ts keeps this list in step with next.config.ts.
 */
export const RETIRED_BLOG_PATHS: ReadonlySet<string> = new Set([
  '/tr/blog/why-google-reviews-matter-for-local-business-growth',
  '/en/blog/why-google-reviews-matter-for-local-business-growth',
  '/tr/blog/the-power-of-google-reviews-for-hotels',
  '/tr/blog/handling-negative-customer-reviews',
  '/tr/blog/how-to-increase-restaurant-reviews',
  '/tr/blog/digital-reputation-strategies',
]);

export function isRetiredBlogPost(locale: string, slug: string): boolean {
  return RETIRED_BLOG_PATHS.has(`/${locale}/blog/${slug}`);
}
