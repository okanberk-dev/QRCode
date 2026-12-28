import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { isExternalReviewProvider } from '@/lib/restaurant-features';

/**
 * What the customer's review page (/r/[slug]) knows about a business. Read
 * once per request: the page, its title and the 404 all use it, and
 * `GET /api/restaurants?slug=` answers with the same object.
 *
 * Explicit `select` (CLAUDE.md §14.1): only public fields, and a column the
 * live database does not have yet cannot break the page.
 */
const PUBLIC_RESTAURANT_SELECT = {
  id: true,
  slug: true,
  name: true,
  // Owner's "Geçici olarak kapalıyız" switch — shown on /r/[slug].
  temporarilyClosed: true,
  closedReason: true,
  category: true,
  address: true,
  phone: true,
  googlePlaceId: true,
  // Owner "Platform Bağlantıları" PUT'u SADECE `googleReviewUrl` yazar
  // (`googlePlaceId` = Places ile doğrulanmış id, admin `unverified_platform`
  // filtresi buna bakar). Public surface bunu görmediği için elle
  // kaydedilen Google linki yönlendirmede sessizce yok sayılıyordu.
  googleReviewUrl: true,
  // Owner'ın seçtiği "herkese açık platforma yönlendirme" eşiği
  // (4 | 5, default 5). Public akış bunu okumazsa eşik hep 5 sanılır.
  redirectMinRating: true,
  getirYemekUrl: true,
  yemekSepetiUrl: true,
  trendyolYemekUrl: true,
  // Konaklama / non-delivery vertical platforms — public surface
  // needs them to honour `?platform=tripadvisor|airbnb|booking|yandex`
  // QR params.
  tripAdvisorUrl: true,
  airbnbUrl: true,
  bookingUrl: true,
  yandexUrl: true,
  // Stage 10 — Yelp + Foursquare resolver chain (CLAUDE.md §38.80).
  yelpUrl: true,
  foursquareUrl: true,
  // Per-platform enabled toggles — public review surface honours
  // them via `resolveBestRedirectPlatform` (CLAUDE.md §19.4.3).
  // Owner toggling a platform off in panel must take effect on
  // /r/[slug] without requiring URL removal.
  googleEnabled: true,
  yemekSepetiEnabled: true,
  getirEnabled: true,
  trendyolEnabled: true,
  tripAdvisorEnabled: true,
  airbnbEnabled: true,
  bookingEnabled: true,
  yandexEnabled: true,
  yelpEnabled: true,
  foursquareEnabled: true,
  externalPlatformsEnabled: true,
  primaryColor: true,
  isActive: true,
  // `defaultRedirectPlatform` powers the public review surface's
  // auto-redirect behaviour for high ratings — public-safe.
  defaultRedirectPlatform: true,
  // Stage 57 §38.138 — public review surface "Menüye geri dön" CTA
  // (thanks screen bottom action grid). `menuEnabled` admin master
  // flag + `menuPublished` owner publish toggle (CLAUDE.md §3 + §12).
  // Yalnızca her ikisi true ise public `/menu/[slug]` 404 dönmez;
  // UI conditional render ile button gizler (ölü link önleme).
  menuEnabled: true,
  menuPublished: true,
  // Stage 97 — WhatsApp opt-in channel for low-rating customers
  // on the thanks step (CLAUDE.md §19.1). Three explicit fields,
  // no transitive PII; defensive select pattern (§14.1). Public
  // surface re-validates `whatsappUrl` via `normalizeWhatsAppUrl`
  // and silently hides the button when the URL is missing or
  // invalid even if the toggle is on.
  whatsappUrl: true,
  whatsappReviewEnabled: true,
  whatsappReviewMessage: true,
} as const;

/** Link checks older than this no longer send customers around a platform. */
const CHECK_WINDOW_MS = 24 * 60 * 60 * 1000;

/** The business behind a slug, or null when there is none or it is paused. */
export const loadPublicRestaurant = cache(async (slug: string) => {
  const restaurant = await prisma.restaurant.findUnique({ where: { slug }, select: PUBLIC_RESTAURANT_SELECT });
  if (!restaurant || !restaurant.isActive) return null;

  // The latest check of every platform (§19.4.5): the page skips a platform
  // whose link failed in the last day.
  const checks = await prisma.platformLinkCheck.findMany({
    where: { restaurantId: restaurant.id, checkedAt: { gte: new Date(Date.now() - CHECK_WINDOW_MS) } },
    orderBy: { checkedAt: 'desc' },
    take: 100,
    select: { provider: true, ok: true, checkedAt: true },
  });
  const latestChecks: Record<string, { ok: boolean; checkedAt: string }> = {};
  for (const c of checks) {
    latestChecks[c.provider] ??= { ok: c.ok, checkedAt: c.checkedAt.toISOString() };
  }
  if (restaurant.externalPlatformsEnabled) return { ...restaurant, latestChecks };

  // The module is off: only Google is left, whatever is saved.
  return {
    ...restaurant,
    yemekSepetiUrl: null,
    getirYemekUrl: null,
    trendyolYemekUrl: null,
    tripAdvisorUrl: null,
    airbnbUrl: null,
    bookingUrl: null,
    yandexUrl: null,
    yelpUrl: null,
    foursquareUrl: null,
    yemekSepetiEnabled: false,
    getirEnabled: false,
    trendyolEnabled: false,
    tripAdvisorEnabled: false,
    airbnbEnabled: false,
    bookingEnabled: false,
    yandexEnabled: false,
    yelpEnabled: false,
    foursquareEnabled: false,
    defaultRedirectPlatform: isExternalReviewProvider(restaurant.defaultRedirectPlatform)
      ? null
      : restaurant.defaultRedirectPlatform,
    latestChecks,
  };
});

export type PublicRestaurant = NonNullable<Awaited<ReturnType<typeof loadPublicRestaurant>>>;
