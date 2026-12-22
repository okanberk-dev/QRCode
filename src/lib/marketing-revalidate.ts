/**
 * Stage 83 §38.163 — marketing content cache invalidation helpers.
 *
 * Marketing pages now ship as ISR (`revalidate=3600` from
 * `[locale]/layout.tsx`, `revalidate=86400` for legal/corporate). Without
 * an explicit invalidation hook the customer-facing copy could be stale
 * for up to 1 hour (or 1 day for legal pages) after admin saves. These
 * helpers surface the canonical `revalidatePath` calls so save endpoints
 * can wire them in one line and stay DRY.
 *
 * Pattern parity: `src/lib/menu-access.ts:touchMenuUpdated` (CLAUDE.md
 * §38.103). All helpers are fail-soft — `revalidatePath` errors are
 * swallowed so admin save flows never break if the cache layer is
 * unreachable.
 */

import { revalidatePath } from 'next/cache';
import { isSupportedLegalKey } from '@/lib/legal/keys';
import { legalPagePath } from '@/lib/legal/public-pages';

/** Refresh both language pages of a legal document after an admin save or revert. */
export function revalidateLegalDocument(key: string): void {
  if (!isSupportedLegalKey(key)) return;
  try {
    revalidatePath(`/tr${legalPagePath(key, 'tr')}`);
    revalidatePath(`/en${legalPagePath(key, 'en')}`);
  } catch (error) {
    console.error('[revalidateLegalDocument]', error);
  }
}

/**
 * Invalidate the blog list + all blog detail pages (both locales).
 * Called from /api/admin/blog POST/PATCH/DELETE.
 */
export function revalidateBlog(slug?: string): void {
  try {
    revalidatePath('/tr/blog');
    revalidatePath('/en/blog');
    revalidatePath('/tr/blog/rss.xml');
    revalidatePath('/en/blog/rss.xml');
    revalidatePath('/llms-full.txt');
    revalidatePath('/tr/llms-full.txt');
    revalidatePath('/sitemap.xml');
    // Route handlers are tagged as layouts, never as pages: 'page' would match nothing.
    revalidatePath('/md/[locale]/[section]/[slug]', 'layout');
    // Feature and sector pages list guides from the blog (RelatedGuides).
    revalidatePath('/[locale]/features', 'layout');
    revalidatePath('/[locale]/solutions', 'layout');
    if (slug) {
      revalidatePath(`/tr/blog/${slug}`);
      revalidatePath(`/en/blog/${slug}`);
    } else {
      // No specific slug → invalidate all detail pages via the dynamic
      // segment pattern. Next.js will lazily regenerate as visitors hit.
      revalidatePath('/tr/blog/[slug]', 'page');
      revalidatePath('/en/blog/[slug]', 'page');
    }
  } catch (error) {
    console.error('[revalidateBlog]', error);
  }
}

/**
 * Invalidate the entire marketing layout (TR + EN) — used when site
 * settings change (logo, default title, description) since those
 * appear on every marketing page chrome via `getSiteSettings()`.
 */
export function revalidateMarketingChrome(): void {
  try {
    revalidatePath('/tr', 'layout');
    revalidatePath('/en', 'layout');
  } catch (error) {
    console.error('[revalidateMarketingChrome]', error);
  }
}

/**
 * Invalidate every marketing page that shows plan data (pricing, ROI,
 * homepage teaser, feature pages, compare; TR + EN) after admin plan
 * save/delete.
 * Without this, the SubscriptionPlan changes admin made would be stale
 * for up to 1h (ISR `revalidate=3600`) — including annual price override
 * (CLAUDE.md §15.2 `priceYearlyTry`/`Usd`) drift.
 *
 * §38.219 Stage 139 — Defansif aggressive invalidation. Pricing
 * page'i 4 yöntemle invalidate ediyoruz çünkü:
 *   1. `revalidatePath('/tr/pricing')` — concrete locale path
 *   2. `revalidatePath('/en/pricing')` — diğer locale
 *   3. `revalidatePath('/[locale]/pricing', 'page')` — dynamic segment
 *      pattern (Next.js 14+). Bazı edge-case'lerde sadece concrete path
 *      yetmez (örn. ISR cache key dynamic param ile composite).
 *   4. `revalidatePath('/', 'layout')` — root layout cascades to all
 *      pages. Pricing footer/header'da plan-derived content varsa (örn.
 *      "Pro plan başlangıç ₺X" banner) onu da yakalar. Vercel CDN'de
 *      düşük maliyet, defansif overlap.
 *
 * `revalidate*` calls fail-soft (try/catch swallow) — admin save flow
 * cache infra unavailable durumunda da kırılmaz.
 */
export function revalidatePricing(): void {
  try {
    revalidatePath('/tr/pricing');
    revalidatePath('/en/pricing');
    // Dynamic segment fallback for the [locale] pattern. Next.js 14+
    // requires the 'page' type marker when the path contains brackets.
    revalidatePath('/[locale]/pricing', 'page');
    // /roi reads the same plan prices (getActivePlans).
    revalidatePath('/tr/roi');
    revalidatePath('/en/roi');
    revalidatePath('/[locale]/roi', 'page');
    // Homepage pricing teaser (HomePricing).
    revalidatePath('/tr');
    revalidatePath('/en');
    revalidatePath('/[locale]', 'page');
    // Feature pages name the plan that includes them (getActivePlans). The
    // 'layout' type hits every page under /[locale]/features (Next derives a
    // `/[locale]/features/layout` tag for each, with or without a layout file).
    revalidatePath('/[locale]/features', 'layout');
    revalidatePath('/tr/features', 'layout');
    revalidatePath('/en/features', 'layout');
    revalidatePath('/[locale]/compare', 'page');
    // /llms.txt prints plan, extra-business and module prices.
    revalidatePath('/llms.txt');
    revalidatePath('/llms-full.txt');
    revalidatePath('/tr/llms-full.txt');
  } catch (error) {
    console.error('[revalidatePricing]', error);
  }
}

/**
 * After an admin edits add-on module prices (PUT /api/admin/module-addons,
 * CLAUDE.md §5.2, §15.2): every marketing page that prints an add-on price,
 * in both locales. /pricing (plan card chips, add-on table, comparison table,
 * FAQ), the homepage (HomePricing "modules from ₺…/month") and the feature
 * pages (FeaturePageLayout plan note "… or add it to Başlangıç for ₺…/month",
 * every page under /[locale]/features). These are the same pages that show
 * plan data, so this is revalidatePricing; a page that starts printing add-on
 * prices must be added there. Fail-soft.
 */
export function revalidateModuleAddonPrices(): void {
  revalidatePricing();
}
