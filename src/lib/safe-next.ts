/**
 * Where to go after sign-in / sign-up: `?next=` (panel pages, checkout) or the
 * older `?redirect=` (billing review page). Only a same-origin path is
 * accepted — it must start with "/", not "//" or "/\", carry no scheme, no
 * backslash and no control characters — so a crafted link cannot send the
 * person to another site after they sign in. Pure; tests/safe-next.test.ts.
 */

const MAX_LENGTH = 2048;
const PROBE_ORIGIN = 'https://next.invalid';

/** The path when it is a safe same-origin path, otherwise null. */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const path = value.trim();
  if (path.length === 0 || path.length > MAX_LENGTH) return null;
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  // Browsers read "\" as "/" in http(s) URLs ("/\evil.com" = "//evil.com").
  if (path.includes('\\')) return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  // Belt and braces: the path must resolve on the same origin.
  try {
    if (new URL(path, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return null;
  } catch {
    return null;
  }
  return path;
}

/** `next` first, then the legacy `redirect` parameter. */
export function readNextParam(params: { get(name: string): string | null } | null | undefined): string | null {
  if (!params) return null;
  return safeNextPath(params.get('next')) ?? safeNextPath(params.get('redirect'));
}

/** The same, for a server page's `searchParams` record. */
export function nextFromSearchParams(
  sp: Record<string, string | string[] | undefined> | null | undefined,
): string | null {
  if (!sp) return null;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return safeNextPath(first(sp.next)) ?? safeNextPath(first(sp.redirect));
}

/** `href` with `?next=` (or `&next=`) added when there is a safe next path. */
export function withNext(href: string, next: string | null | undefined): string {
  const safe = safeNextPath(next);
  if (!safe) return href;
  return `${href}${href.includes('?') ? '&' : '?'}next=${encodeURIComponent(safe)}`;
}
