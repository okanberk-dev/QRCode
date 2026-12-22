/**
 * The site-wide default share image is a brand graphic, not a cover: posts
 * that only have it get the plain stone pad instead.
 */
const DEFAULT_SHARE_IMAGE = /\/images\/open-graph-(tr|en)\.png$/;

export function coverFor(raw: string | null | undefined): string {
  const url = raw?.trim() ?? '';
  return url && !DEFAULT_SHARE_IMAGE.test(url) ? url : '';
}
