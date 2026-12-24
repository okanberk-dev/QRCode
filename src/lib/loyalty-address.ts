import { loyaltyCardPath, loyaltyJoinPath } from './loyalty';

/** What printed codes and mailed links carry (`loyaltyPublicBaseUrl`). */
const OUR_HOSTS = ['www.buaze.com', 'buaze.com'];

export interface LoyaltyAddress {
  slug: string;
  /** Secret of a card; null on a business's join address. */
  token: string | null;
  /** Path to open. Nothing else of the scanned text is used. */
  href: string;
}

/**
 * A scanned or pasted loyalty address (`/l/<slug>`, `/l/<slug>/k/<token>`).
 * Only our own site counts; `here` is the host the page is open on.
 */
export function readLoyaltyAddress(value: string, here: string): LoyaltyAddress | null {
  const text = value.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!OUR_HOSTS.includes(url.host) && url.host !== here) return null;
  const [, slug, token = null] = /^\/l\/([a-z0-9-]{1,80})(?:\/k\/([A-Za-z0-9_-]{24,64}))?\/?$/.exec(url.pathname) ?? [];
  if (!slug) return null;
  return { slug, token, href: token ? loyaltyCardPath(slug, token) : `${loyaltyJoinPath(slug)}?source=qr` };
}
