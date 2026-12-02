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

/**
 * Map legal document key → marketing route slug.
 *
 * The two slugs in each pair (TR + EN) reuse the same DB key but render
 * at different paths. We only need to invalidate the marketing slug here
 * since the layout-level ISR cascades to both locales when any locale's
 * page is regenerated.
 *
 * Adding a new legal doc:
 *   1. Add the DB key here paired with its public slug.
 *   2. Add `export const revalidate = 86400` to the page (CLAUDE.md
 *      §38.163 Phase 2).
 *   3. The save endpoint already calls `revalidateLegalDocument(key)` —
 *      no further wiring needed.
 */
const LEGAL_KEY_TO_SLUG: Record<string, string> = {
  'kvkk-aydinlatma': 'kvkk',
  'gizlilik-politikasi': 'gizlilik',
  'cerez-politikasi': 'cookie',
  'ticari-ileti': 'ticari-ileti',
  'kullanim-sozlesmesi': 'kullanim-sozlesmesi',
  'kabul-edilebilir-kullanim': 'kabul-edilebilir-kullanim',
  'mesafeli-hizmet-sozlesmesi': 'mesafeli-hizmet-sozlesmesi',
  'iade-iptal-politikasi': 'iade-iptal-politikasi',
  'veri-isleyici-sozlesmesi': 'veri-isleyici-sozlesmesi',
  'sadakat-uyelik-kosullari': 'sadakat-uyelik-kosullari',
  'sadakat-aydinlatma': 'sadakat-aydinlatma',
  'musteri-hesabi-kosullari': 'musteri-hesabi-kosullari',
  'musteri-hesabi-aydinlatma': 'musteri-hesabi-aydinlatma',
  'sadakat-isletme-eki': 'sadakat-isletme-eki',
  'veri-ihlali-mudahale': 'veri-ihlali-mudahale',
  'icerik-moderasyon': 'icerik-moderasyon',
  'acik-riza': 'acik-riza',
  'privacy-policy': 'privacy',
  'terms-of-service': 'terms',
};

/**
 * Invalidate a single legal doc page after admin save / revert.
 * Both /tr/{slug} and /en/{slug} are revalidated since both render the
 * same Prisma row keyed by `key`.
 */
export function revalidateLegalDocument(key: string): void {
  const slug = LEGAL_KEY_TO_SLUG[key];
  if (!slug) return;
  try {
    revalidatePath(`/tr/${slug}`);
    revalidatePath(`/en/${slug}`);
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
  } catch (error) {
    console.error('[revalidatePricing]', error);
  }
}

/**
 * After an admin edits add-on module prices (PUT /api/admin/module-addons,
 * CLAUDE.md §5.2, §15.2): every marketing page that prints an add-on price,
 * in both locales. /pricing (plan card chips, add-on table, comparison table,
 * FAQ), the homepage (HomePricing "modules from ₺…/month") and the feature
 * pages (FeaturePageLayout plan note "… or add it to Başlangıç for ₺…/month")
 * — revalidatePricing covers all of them; the home page is also refreshed
 * as a whole tree here because HomePricing sits inside it. Fail-soft.
 */
export function revalidateModuleAddonPrices(): void {
  revalidatePricing();
  try {
    revalidatePath('/[locale]', 'page');
    revalidatePath('/tr', 'page');
    revalidatePath('/en', 'page');
    revalidatePath('/[locale]/features/[...]', 'page');
  } catch (error) {
    console.error('[revalidateModuleAddonPrices]', error);
  }
}
