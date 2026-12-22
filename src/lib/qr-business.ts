// Business fields the QR dialog needs: its name and colour, and which review
// pages a code can open. One select for both panels' QR pages, so the two
// lists cannot drift apart.

export const QR_BUSINESS_SELECT = {
  id: true,
  slug: true,
  name: true,
  isActive: true,
  primaryColor: true,
  category: true,
  defaultRedirectPlatform: true,
  externalPlatformsEnabled: true,
  googleReviewUrl: true,
  googleEnabled: true,
  yemekSepetiUrl: true,
  yemekSepetiEnabled: true,
  getirYemekUrl: true,
  getirEnabled: true,
  trendyolYemekUrl: true,
  trendyolEnabled: true,
  tripAdvisorUrl: true,
  tripAdvisorEnabled: true,
  airbnbUrl: true,
  airbnbEnabled: true,
  bookingUrl: true,
  bookingEnabled: true,
  yandexUrl: true,
  yandexEnabled: true,
  yelpUrl: true,
  yelpEnabled: true,
  foursquareUrl: true,
  foursquareEnabled: true,
} as const;

export interface QrBusiness {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  primaryColor: string | null;
  category: string | null;
  defaultRedirectPlatform: string | null;
  externalPlatformsEnabled: boolean;
  googleReviewUrl: string | null;
  googleEnabled: boolean;
  yemekSepetiUrl: string | null;
  yemekSepetiEnabled: boolean;
  getirYemekUrl: string | null;
  getirEnabled: boolean;
  trendyolYemekUrl: string | null;
  trendyolEnabled: boolean;
  tripAdvisorUrl: string | null;
  tripAdvisorEnabled: boolean;
  airbnbUrl: string | null;
  airbnbEnabled: boolean;
  bookingUrl: string | null;
  bookingEnabled: boolean;
  yandexUrl: string | null;
  yandexEnabled: boolean;
  yelpUrl: string | null;
  yelpEnabled: boolean;
  foursquareUrl: string | null;
  foursquareEnabled: boolean;
}
