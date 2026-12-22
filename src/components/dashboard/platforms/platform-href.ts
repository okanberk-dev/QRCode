/** Page of one platform's link, for one business. */
export function platformPageHref(locale: 'tr' | 'en', slug: string, restaurantId: string): string {
  return `/${locale}/dashboard/platforms/${slug}?restaurantId=${encodeURIComponent(restaurantId)}`;
}
