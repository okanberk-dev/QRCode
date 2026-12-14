// Google "write a review" link for a Place ID, shared by the free profile
// check (/solutions/google-profile-check) and the free QR generator
// (/solutions/qr-generator).
//
// Client-safe and deliberately tiny: the QR generator page must not pull in
// google-places.ts (and zod) just to validate an ID. The two regexes mirror
// PLACE_ID_RE / PLACE_ID_PREFIX_RE in google-places.ts; a test keeps them in
// step.
//
// The QR generator prefill takes a Place ID, never a URL: a link like
// /solutions/qr-generator?review=<id> can only ever produce a Google review
// link, so nobody can send a business owner a page that prints a QR code for
// someone else's site.

const PLACE_ID_RE = /^[A-Za-z0-9_-]{20,512}$/;
const PLACE_ID_PREFIX_RE = /^(?:ChIJ|GhIJ|Eh|Ei)/;

/** Same limit as the QR generator's business name field. */
export const QR_PREFILL_NAME_MAX = 60;

export function isReviewLinkPlaceId(value: unknown): value is string {
  return typeof value === 'string' && PLACE_ID_RE.test(value) && PLACE_ID_PREFIX_RE.test(value);
}

/** The page where a customer writes a review on Google; null for a bad ID. */
export function googleReviewLinkFor(placeId: unknown): string | null {
  if (!isReviewLinkPlaceId(placeId)) return null;
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  // Control and format characters (bidi overrides, zero-width) never belong
  // on a printed card.
  return raw
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, QR_PREFILL_NAME_MAX)
    .trim();
}

/** Link to the free QR generator, filled with this business's review link. */
export function qrGeneratorReviewHref(locale: 'tr' | 'en', placeId: string, name: string | null): string {
  const params = new URLSearchParams({ review: placeId });
  const cleaned = cleanName(name);
  if (cleaned) params.set('name', cleaned);
  return `/${locale}/solutions/qr-generator?${params.toString()}`;
}

/** Reads `?review=<placeId>&name=` on the QR generator; null when absent or invalid. */
export function readQrPrefill(search: string): { url: string; name: string } | null {
  const params = new URLSearchParams(search);
  const url = googleReviewLinkFor(params.get('review'));
  if (!url) return null;
  return { url, name: cleanName(params.get('name')) };
}
