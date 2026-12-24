import path from "node:path";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import withBundleAnalyzer from "@next/bundle-analyzer";
import { embedGoogleRewrites } from "./src/lib/embed-variant";
import { retiredPageRedirects } from "./src/lib/seo/retired-pages";
import reactDomFixes from "./scripts/react-dom-fixes.cjs";

// Bundle analyzer — manuel monitoring tool. `ANALYZE=true npm run build`
// `.next/analyze/{client,nodejs,edge}.html` raporları üretir. Default
// `enabled: false` → ANALYZE env yokken no-op (build davranışı değişmez).
// CLAUDE.md §38.99 — yeni dep eklerken public bundle delta kontrolü için.
const withAnalyzer = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

const firebaseAuthProxyTarget =
  process.env.FIREBASE_AUTH_PROXY_TARGET ||
  (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    ? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebaseapp.com`
    : '');

function isMaintenanceBuild(): boolean {
  const v = (process.env.MAINTENANCE_MODE ?? '').trim().toLowerCase();
  return v === '1' || v === 'true';
}

// Locale-less public URLs (/pricing, /contact, /iletisim ...) used to 404: they are what
// people type, what other sites link to and what AI assistants guess. Negotiated, so
// temporary (307): Accept-Language starting with "en" -> /en/..., everything else
// (including crawlers without the header) -> /tr/... (TR is the primary locale, x-default).
// Only an explicit allow-list: /api, /admin, /dashboard, /r, /menu, /s, /embed stay untouched.
const LOCALE_LESS_SEGMENTS = [
  'about', 'blog', 'careers', 'compare', 'contact', 'cookie', 'faq', 'features', 'glossary',
  'google-compliance', 'help', 'how-it-works', 'integrations', 'press', 'pricing', 'roi',
  'solutions', 'vs', 'kvkk', 'terms', 'ticari-ileti', 'kullanim-sozlesmesi',
  'mesafeli-hizmet-sozlesmesi', 'iade-iptal-politikasi', 'veri-isleyici-sozlesmesi',
  'veri-ihlali-mudahale', 'icerik-moderasyon', 'kabul-edilebilir-kullanim', 'acik-riza',
];
// Turkish / alternative spellings -> [tr destination, en destination]
const LOCALE_LESS_ALIASES: Record<string, [string, string]> = {
  iletisim: ['contact', 'contact'],
  fiyatlandirma: ['pricing', 'pricing'],
  hakkimizda: ['about', 'about'],
  ozellikler: ['features', 'features'],
  cozumler: ['solutions', 'solutions'],
  'nasil-calisir': ['how-it-works', 'how-it-works'],
  yardim: ['help', 'help'],
  sozluk: ['glossary', 'glossary'],
  sss: ['faq', 'faq'],
  gizlilik: ['gizlilik', 'privacy'],
  privacy: ['gizlilik', 'privacy'],
};

function localeLessRedirects() {
  const enHeader = [{ type: 'header' as const, key: 'accept-language', value: '^en.*' }];
  const rules: { source: string; destination: string; permanent: false; has?: typeof enHeader }[] = [];
  const add = (seg: string, trDest: string, enDest: string) => {
    rules.push({ source: `/${seg}/:path*`, has: enHeader, destination: `/en/${enDest}/:path*`, permanent: false });
    rules.push({ source: `/${seg}/:path*`, destination: `/tr/${trDest}/:path*`, permanent: false });
  };
  for (const seg of LOCALE_LESS_SEGMENTS) add(seg, seg, seg);
  for (const [seg, [tr, en]] of Object.entries(LOCALE_LESS_ALIASES)) add(seg, tr, en);
  return rules;
}

const nextConfig: NextConfig = {
  // Do not announce the framework in every response.
  poweredByHeader: false,

  images: {
    // Resized pictures are kept for a week. The default (one minute) made the
    // server re-encode the same files all day and browsers re-check them on
    // every visit. A picture replaced under the same name is refreshed within
    // the week; give it a new name to switch at once.
    minimumCacheTTL: 604_800,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },

  // SEO: never stream metadata into <body>. Next 15.2+ "streaming metadata"
  // renders <title>, description, canonical, hreflang and robots at the END
  // of <body> on dynamically rendered pages for every user agent except a
  // short list of "HTML-limited" bots. Googlebot is not on that list (it runs
  // JS), and neither are GPTBot / ClaudeBot / PerplexityBot / OAI-SearchBot,
  // which do not run JS at all. Google only honours rel=canonical and
  // hreflang inside <head>, and Search Console's live test (Google-
  // InspectionTool) gets head metadata while the real crawl did not — a
  // mismatch that is invisible in GSC. /.*/ makes metadata blocking for all
  // requests, so every crawler gets it in <head>. Cost: a dynamic page waits
  // for generateMetadata before flushing <head>; ours are cheap.
  htmlLimitedBots: /.*/,

  typescript: {
    ignoreBuildErrors: true,
  },

  // Two React DOM bugs in the copy Next.js 15.5 vendors (19.2 canary): a page
  // that suspends while hydrating is thrown away and drawn again (error #418),
  // and a navigation whose data arrives while React is drawing it stays stuck,
  // so the tap seems ignored. This pre-loader adds the upstream fixes
  // (facebook/react#35494, #36134) to Next's react-dom at build time. Remove
  // it when Next.js ships React 19.3+ (CLAUDE.md §65).
  webpack(config: { module: { rules: unknown[] } }) {
    config.module.rules.push({
      test: reactDomFixes.TARGET_PATTERN,
      enforce: 'pre',
      loader: path.join(process.cwd(), 'scripts', 'react-dom-fixes.cjs'),
    });
    return config;
  },
  eslint: {
    ignoreDuringBuilds: true,
  },

  // Tree-shake hint — lucide-react 1000+ icon export ediyor; default
  // tree-shake bu volume'da fail edebilir. `optimizePackageImports` Next 14+
  // feature: yalnız import edilen icon'lar bundle'a girer. CLAUDE.md §34.13.
  //
  // Stage 83 §38.163 — extended: date-fns is used by blog date formatting;
  // the package ships every locale + every fn unless tree-shake is hinted.
  // (framer-motion was removed in 2026-11: nothing imported it any more.)
  experimental: {
    optimizePackageImports: ['lucide-react', 'date-fns'],
    // The app has one root layout per top-level segment (so /en pages are
    // served with lang="en", see src/components/root/RootHtml.tsx). With no
    // app/layout.tsx, unmatched URLs need app/global-not-found.tsx.
    globalNotFound: true,
  },

  async rewrites() {
    const firebaseProxy = firebaseAuthProxyTarget
      ? [
          {
            source: '/__/auth/:path*',
            destination: `https://${firebaseAuthProxyTarget}/__/auth/:path*`,
          },
          {
            source: '/__/firebase/init.json',
            destination: `https://${firebaseAuthProxyTarget}/__/firebase/init.json`,
          },
        ]
      : [];

    // Maintenance mode (CLAUDE.md §55): a build with MAINTENANCE_MODE=1 sends
    // every request — pages, APIs, crons on localhost, webhooks — to a 503
    // handler, so nothing writes to the database. /api/health and Next's own
    // assets stay reachable. Off by default; costs nothing when off.
    const maintenance = isMaintenanceBuild()
      ? [{ source: '/:path((?!api/health|api/maintenance|_next/).*)', destination: '/api/maintenance' }]
      : [];

    // Markdown copies of articles for AI systems: /tr/blog/<slug>.md →
    // src/app/md (a route segment cannot match part of a path segment).
    const markdownCopies = [
      { source: '/:locale(tr|en)/:section(blog|help)/:slug([a-z0-9-]+).md', destination: '/md/:locale/:section/:slug' },
    ];

    // §56 — Google reviews widget: query options → cached (ISR) path variant.
    return {
      beforeFiles: [...maintenance, ...embedGoogleRewrites(), ...markdownCopies],
      afterFiles: firebaseProxy,
      fallback: [],
    };
  },

  // 301 redirects to preserve link equity when public-facing slugs are renamed.
  // Add new entries here whenever a marketing route changes path.
  async redirects() {
    return [
      ...localeLessRedirects(),
      // §57 — retired / merged marketing pages (301).
      ...retiredPageRedirects(),
      // Marketing slug rename: /features/ai-copilot → /features/pulse-ai
      // Audit Section 5: URL slug must match the canonical product name.
      {
        source: '/:locale(tr|en)/features/ai-copilot',
        destination: '/:locale/features/pulse-ai',
        permanent: true,
      },

      // Blog slug aliases — preserve old URLs (Google index, social shares)
      // when content was renamed. Per-locale because TR and EN slugs differ.
      // To add a new alias, append two entries (one per locale) and redeploy.
      {
        source: '/tr/blog/why-google-reviews-matter-for-local-business-growth',
        destination: '/tr/blog/yerel-isletmeler-icin-google-yorumlari-neden-onemli',
        permanent: true,
      },
      {
        source: '/en/blog/why-google-reviews-matter-for-local-business-growth',
        destination: '/en/blog/why-google-reviews-matter-for-local-businesses',
        permanent: true,
      },

      // SEO §35 (2026-06-03) — TR blog posts had English slugs, weakening
      // Turkish keyword signal in the URL. Slugs were renamed in the DB to
      // Turkish; these /tr-scoped 301s preserve any indexed equity from the
      // old English URLs. EN posts keep the English slug (unaffected — these
      // sources are /tr/ only).
      {
        source: '/tr/blog/the-power-of-google-reviews-for-hotels',
        destination: '/tr/blog/oteller-icin-google-yorumlarinin-gucu',
        permanent: true,
      },
      {
        source: '/tr/blog/handling-negative-customer-reviews',
        destination: '/tr/blog/olumsuz-musteri-yorumlarini-yonetme',
        permanent: true,
      },
      {
        source: '/tr/blog/how-to-increase-restaurant-reviews',
        destination: '/tr/blog/restoran-yorumlari-nasil-artirilir',
        permanent: true,
      },
      {
        source: '/tr/blog/digital-reputation-strategies',
        destination: '/tr/blog/dijital-itibar-yonetimi-stratejileri',
        permanent: true,
      },

      // SEO (2026-09) — Search Console "Not found (404)" cleanup.
      // `bilgi-guvenligi` was deliberately removed (CLAUDE.md §5.3, Sentry
      // encoding crash); external links and Google's memory still point at
      // it, so 301 to the KVKK page rather than leaving a bare 404.
      {
        source: '/:locale(tr|en)/bilgi-guvenligi',
        destination: '/:locale/kvkk',
        permanent: true,
      },
      // A `/legal/` path prefix never existed on this site (CLAUDE.md
      // §38.131 — public legal routes use short slugs). The cookie banner
      // and the register form shipped `/legal/...` hrefs, so these URLs are
      // in Google's index; 301 them onto the real routes.
      {
        source: '/:locale(tr|en)/legal/cerez-politikasi',
        destination: '/:locale/cookie',
        permanent: true,
      },
      // Customer campaign mail feature removed (CLAUDE.md §38.241) — its
      // marketing page was indexed; send it to the features overview.
      {
        source: '/:locale(tr|en)/features/campaigns',
        destination: '/:locale/features',
        permanent: true,
      },
      {
        source: '/:locale(tr|en)/dashboard/campaigns/:path*',
        destination: '/:locale/dashboard/customers',
        permanent: true,
      },
      {
        source: '/admin/campaign-approvals/:path*',
        destination: '/admin/dashboard',
        permanent: true,
      },
      {
        source: '/admin/customer-campaign-templates/:path*',
        destination: '/admin/dashboard',
        permanent: true,
      },
      // Privacy policy lives at one slug per locale (TR /gizlilik, EN
      // /privacy). Both slugs used to render the same document with their own
      // self-canonical — four duplicate URLs in Google's index.
      {
        source: '/tr/privacy',
        destination: '/tr/gizlilik',
        permanent: true,
      },
      {
        source: '/en/gizlilik',
        destination: '/en/privacy',
        permanent: true,
      },
      // Illustrative case studies / customer stories were removed (not real
      // customers — a trust and E-E-A-T risk). Keep any indexed URL alive.
      {
        source: '/:locale(tr|en)/customer-stories/:path*',
        destination: '/:locale/features',
        permanent: true,
      },
      {
        source: '/:locale(tr|en)/case-study/:path*',
        destination: '/:locale/features',
        permanent: true,
      },
      // 2026-11 (Stage 172): /blog/google-2026 was a static page of invented
      // "Google 2026 update" news with a fictional author — deleted.
      {
        source: '/:locale(tr|en)/blog/google-2026',
        destination: '/:locale/blog',
        permanent: true,
      },
      // 2026-11 (Stage 172): help articles that described features Buaze
      // does not have (API keys, webhooks, Slack routing, tags/assignment,
      // 2FA, group billing…) were removed. Each old URL goes to the article
      // that answers the same question truthfully.
      {
        source:
          '/:locale(tr|en)/help/:slug(api-key-basics|webhook-events|webhook-payload-anatomy|rate-limit-strategy|sandbox-and-staging|integration-resilience-runbook)',
        destination: '/:locale/help/csv-export-bi',
        permanent: true,
      },
      { source: '/:locale(tr|en)/help/campaign-qr-utm', destination: '/:locale/help/qr-platform-table-links', permanent: true },
      { source: '/:locale(tr|en)/help/tags-and-assignment', destination: '/:locale/help/review-search-and-filters', permanent: true },
      { source: '/:locale(tr|en)/help/slack-discord-webhook-routing', destination: '/:locale/help/notification-emails', permanent: true },
      { source: '/:locale(tr|en)/help/usage-thresholds-alerts', destination: '/:locale/help/plans-trial-upgrade', permanent: true },
      { source: '/:locale(tr|en)/help/invoice-vat-and-titles', destination: '/:locale/help/invoices-cancelation', permanent: true },
      { source: '/:locale(tr|en)/help/multi-account-and-franchise-billing', destination: '/:locale/help/multi-location-management', permanent: true },
      { source: '/:locale(tr|en)/help/two-factor-and-session-management', destination: '/:locale/help/security-best-practices', permanent: true },
      { source: '/:locale(tr|en)/help/category/api-webhook', destination: '/:locale/help', permanent: true },
      {
        source: '/:locale(tr|en)/legal/kvkk-aydinlatma',
        destination: '/:locale/kvkk',
        permanent: true,
      },
      {
        source: '/:locale(tr|en)/legal/ticari-ileti',
        destination: '/:locale/ticari-ileti',
        permanent: true,
      },
    ];
  },

  async headers() {
    // Site-wide CSP — "A group" defensive directives only. Each one closes a
    // known XSS / clickjacking vector without restricting any script source
    // we currently load (no `script-src` / `style-src` here — those need the
    // 3rd-party allowlist mapping documented in CLAUDE.md §37.8 before they
    // can be flipped on without breaking GTM, Yandex, Sentry, Firebase auth,
    // reCAPTCHA, Vercel preview comments, etc).
    //
    //   - frame-ancestors 'self'         CSP-equivalent of XFO; modern
    //                                    browsers treat this as the source
    //                                    of truth, XFO is fallback.
    //   - base-uri 'self'                Blocks <base> tag injection — a
    //                                    common DOM-based-XSS pivot.
    //   - form-action 'self'             Forms can only POST to our own
    //                                    origin; every form in the codebase
    //                                    targets /api/* (verified).
    //   - object-src 'none'              No <object>/<embed>/<applet> in
    //                                    the codebase — full deny.
    //   - upgrade-insecure-requests      Belt-and-suspenders on top of the
    //                                    HTTPS-only deploy: any sneaky
    //                                    http:// reference auto-upgrades.
    const SITE_CSP = [
      "frame-ancestors 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      'upgrade-insecure-requests',
    ].join('; ');

    // /embed/* keeps `frame-ancestors *` (third-party iframe is the entire
    // point of the widget) but inherits the rest of the A-group directives.
    const EMBED_CSP = [
      'frame-ancestors *',
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; ');

    // Permissions-Policy: what this origin may ask the browser for. Third-party
    // frames get none of it, and every use still needs the person's own yes.
    //   camera=(self) — the loyalty counter scans a customer's card QR
    //   (ScanDialog). It was `camera=()` until 2026-12-22, which made the
    //   browser refuse the camera on the live site without ever asking. The
    //   rule is site-wide, not per path: after signing in, the panel runs in
    //   the document that served /auth/login, so that page's policy counts.
    //   geolocation=(self) — a business can ask staff to be at the door when
    //   they check in (/mesai), and sets its own position in the panel.
    const PERMISSIONS_POLICY = [
      'camera=(self)',
      'geolocation=(self)',
      'microphone=()',
      'unload=*',
      'interest-cohort=()',
      'browsing-topics=()',
      'payment=()',
      'usb=()',
      // `bluetooth` is not a Permissions-Policy feature Chrome recognises; it
      // only produced an "Unrecognized feature" console warning on every page.
      'serial=()',
    ].join(', ');

    return [
      // Language of each locale tree, as an HTTP signal too: the root layout
      // serves <html lang="tr"> for every route (an inline script switches
      // /en/* before paint), so non-JS crawlers (Bing, Yandex, AI bots) get
      // the right language from this header plus hreflang.
      { source: '/tr', headers: [{ key: 'Content-Language', value: 'tr' }] },
      { source: '/tr/:path*', headers: [{ key: 'Content-Language', value: 'tr' }] },
      { source: '/en', headers: [{ key: 'Content-Language', value: 'en' }] },
      { source: '/en/:path*', headers: [{ key: 'Content-Language', value: 'en' }] },
      // Site CSP everywhere except the PayNKolay hand-off page: that page
      // form-POSTs to the bank's payment host, and Chrome applies
      // `form-action` to the whole redirect chain (PayNKolay → card-issuer
      // 3D Secure page), so `'self'` would stop the payment. The route sends
      // its own strict CSP instead (src/app/api/billing/paynkolay/checkout).
      {
        source: '/((?!api/billing/paynkolay/checkout).*)',
        headers: [{ key: 'Content-Security-Policy', value: SITE_CSP }],
      },
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
          // Adobe Flash + Acrobat PDF cross-domain policy lookup engelleme.
          // Buaze hiç Flash/PDF cross-domain content servis etmiyor; bu header
          // legacy istemcilerin `crossdomain.xml` lookup'ı yapmasını ve
          // attacker'ın bunu auto-trust kabul etmesini bloke eder. Modern
          // baseline security header (CLAUDE.md §34.15).
          { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
          { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
          // Cross-Origin-Opener-Policy — Firebase Google sign-in popup uses
          // `signInWithPopup` which polls `popup.closed` and calls
          // `popup.close()` after the auth callback completes. Modern Chrome
          // emits "Cross-Origin-Opener-Policy policy would block the
          // window.closed/close call" warnings when COOP is unset, and the
          // strict `same-origin` variant breaks Firebase popup entirely.
          //
          // `same-origin-allow-popups` is the canonical choice:
          //   - opener can still call `popup.closed` / `popup.close()` on
          //     same-origin popups (Firebase auth iframe + Buaze auth windows)
          //   - cross-origin popups remain isolated (Spectre-class protection
          //     preserved at the cross-origin boundary)
          //   - Firebase resmi rehberi tam olarak bu değeri öneriyor
          //     (https://firebase.google.com/docs/auth/web/redirect-best-practices)
          //
          // CLAUDE.md §37.8 B-group — operatör onayı + Firebase popup runtime
          // test sonrası site-wide enforce. Stage closure §38.227.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
        ],
      },
      // /__/auth/* + /__/firebase/* — Firebase Auth pages proxied onto our
      // own domain by the rewrites above (Google sign-in popup handler +
      // the hidden auth iframe). These are Firebase's documents, not ours,
      // so the site-wide COOP / CSP must not leak onto them.
      //
      // Why COOP breaks the popup: the popup loads /__/auth/handler with our
      // `same-origin-allow-popups`, then navigates to accounts.google.com
      // (COOP unsafe-none). Mismatched COOP values on a cross-origin
      // navigation force a browsing-context-group switch, which severs
      // `window.opener` for good. The handler can then neither hand the
      // result back to the opener nor `window.close()` itself — the popup
      // stays open on a blank page while the opener waits on Firebase's 8 s
      // "popup closed" timer. With `unsafe-none` here the opener survives
      // the round trip and the handler closes the popup as designed.
      //
      // Later header entries override earlier ones for the same key (the
      // /embed/* entry below relies on the same rule). CSP keeps only the
      // framing/plugin directives; `form-action` is dropped because some
      // Firebase providers finish with a form POST.
      {
        source: '/__/:path*',
        headers: [
          { key: 'Cross-Origin-Opener-Policy', value: 'unsafe-none' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'" },
        ],
      },
      // /embed/* — public iframe widget. Sadece bu path için frame
      // restrictions gevşetilir (CLAUDE.md §34.10). Site geneli korumalı
      // (SAMEORIGIN) kalır. ALLOWALL eski browser'lar için placeholder;
      // modern browser'lar `frame-ancestors *` CSP'sini takip eder.
      {
        source: '/embed/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'ALLOWALL' },
          { key: 'Content-Security-Policy', value: EMBED_CSP },
        ],
      },
      // X-Robots-Tag — defense-in-depth on top of robots.ts (CLAUDE.md
      // §34.16). robots.ts disallow is a *suggestion* a bot may ignore;
      // the X-Robots-Tag HTTP header is the *enforced* signal at the
      // response layer. Applied to:
      //   /api/*    — JSON endpoints, never indexable
      //   /admin/*  — internal panel
      //   /r/*      — public review surface (per-restaurant) — SEO-irrelevant,
      //               and indexing them would dilute the marketing site
      //               for thousands of long-tail slugs
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        ],
      },
      {
        source: '/r/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
        ],
      },
      {
        // Loyalty join + card pages (CLAUDE.md §60). The card link is the
        // card's secret: never indexed, never sent on as a referrer.
        source: '/l/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      {
        // Buaze customer account pages (CLAUDE.md §61): private, carry reset tokens.
        source: '/hesap/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      {
        source: '/hesap',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      // The staff panel (CLAUDE.md §69): somebody's hours; an invitation
      // carries its secret in the address.
      ...['/personel', '/personel/:path*'].map((source) => ({
        source,
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      })),
      {
        // Staff check-in and the door screen (CLAUDE.md §68): the address
        // carries the door code or the key of the screen.
        source: '/mesai/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
      // Long-lived cache for static assets that are content-hashed at the
      // path level (favicon variants, embed wrapper script, manifest).
      // Vercel CDN already serves Next's `/_next/static/*` with immutable
      // headers, but anything we ship from `public/` falls back to a short
      // default. PageSpeed flagged ~74 KiB of cache savings here — fixing
      // it shaves repeat-view load + helps the "Use efficient cache
      // lifetimes" insight (CLAUDE.md §34.14).
      //
      // We don't add a hash to these paths so we keep them at 1 year +
      // SWR — when the file content changes the operator does a cache
      // bust manually (rename the file or query-string the references,
      // matching the existing `?v=3` discipline in layout.tsx icon meta).
      {
        source: '/buaze-embed.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      ...['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png'].map(
        (source) => ({
          source,
          headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
        }),
      ),
      {
        source: '/site.webmanifest',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=86400' }],
      },
      {
        // Share pictures, structured-data pictures, platform logos.
        source: '/:dir(images|platforms)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }],
      },
      {
        // DB-driven prices (ISR 1 h, revalidated on plan saves): browsers re-check, the CDN keeps it an hour.
        source: '/llms.txt',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' },
        ],
      },
    ];
  },
};

// Always wrap with Sentry per the canonical SDK skill — when SENTRY_AUTH_TOKEN
// is missing the plugin skips source-map upload silently; runtime SDK init is
// gated separately on SENTRY_DSN inside instrumentation.ts / *.config.ts.
//
// Wrap order (CLAUDE.md §38.99): `withBundleAnalyzer` Sentry'nin **içine**
// sarılır — Sentry webpack plugin son aşamada çalışmalı (source map upload).
// Analyzer önce nextConfig'i wrap eder; Sentry de output'u sarar.
export default withSentryConfig(withAnalyzer(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  // Upload source maps for the App Router client bundles too.
  widenClientFileUpload: true,
  // Tunnel SDK traffic through the app origin to dodge ad-blockers.
  // Middleware matcher is `/admin/:path*` so /monitoring is already excluded.
  tunnelRoute: '/monitoring',
  webpack: {
    // Hide Sentry's own logger noise from the production browser console.
    // (Replaces the deprecated top-level `disableLogger: true`.)
    treeshake: { removeDebugLogging: true },
    // `automaticVercelMonitors` was removed: it only wraps Pages Router
    // `pages/api` routes, so it never instrumented our App Router crons.
    // Cron failure handling lives in `withCronGuard` (src/lib/cron-guard.ts).
  },
});
