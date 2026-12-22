// The link inside a rating QR code. Pure: the server routes, the onboarding
// QR and the panel's previews all build it here, so a printed code, its
// preview and a later download are the same link.

/** Public app origin of QR links; a local address is never printed. */
export function qrAppUrl(env: Record<string, string | undefined> = process.env): string {
  const normalized = env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (normalized && !/localhost|127\.0\.0\.1/i.test(normalized)) return normalized;
  return 'https://www.buaze.com';
}

/** `/r/<slug>?source=qr`, with the label and the review page when the code has them. */
export function reviewQrUrl(
  appUrl: string,
  slug: string,
  options: { table?: string | null; platform?: string | null } = {},
): string {
  let url = `${appUrl}/r/${slug}?source=qr`;
  if (options.table) url += `&table=${encodeURIComponent(options.table)}`;
  if (options.platform) url += `&platform=${options.platform}`;
  return url;
}
