/**
 * First-touch sign-up attribution (CLAUDE.md §31.6). Client-safe, pure.
 *
 * The browser keeps the first marketing landing of a visit (utm values, the
 * external referrer's host, the landing path) for 30 days, only with
 * analytics or marketing cookie consent (SignupSourceCapture). Registration
 * sends it; the server normalises it with `resolveSignupAttribution` into
 * short labels on the new User. Never a full URL, a query string, an IP or
 * anything personal.
 */

import { readCookieConsent, type CookieConsentState } from '@/components/legal/cookie-consent-storage';

export const SIGNUP_SOURCE_STORAGE_KEY = 'buaze:signup-source';
export const SIGNUP_SOURCE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** What the browser keeps and sends (raw, still to be normalised). */
export interface SignupTouch {
  source?: string;
  medium?: string;
  campaign?: string;
  referrerHost?: string;
  landingPath?: string;
}

interface StoredTouch extends SignupTouch {
  v: 1;
  /** When the touch was first recorded (ms since epoch). */
  at: number;
}

/** Normalised fields written on the User. */
export interface SignupAttribution {
  signupSource: string;
  signupMedium: string | null;
  signupCampaign: string | null;
  signupReferrerHost: string | null;
  signupLandingPath: string | null;
}

const LABEL_MAX = 64;
const HOST_MAX = 120;
const PATH_MAX = 200;

/** Our own hosts: a referrer from these is not a source. */
const OWN_HOST_SUFFIXES = ['buaze.com'];

/** utm / label → lower-case slug ("Instagram Story" → "instagram-story"), max 64. */
export function normalizeLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[\s+]+/g, '-')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, LABEL_MAX);
  return slug || null;
}

/** Host only, lower case, no port / credentials / path; null when not a host. */
export function normalizeHost(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let raw = value.trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes('://')) {
    try {
      raw = new URL(raw).hostname;
    } catch {
      return null;
    }
  }
  raw = raw.replace(/^[^@]*@/, '').split(/[/:?#]/)[0].replace(/\.$/, '');
  if (!raw || raw.length > HOST_MAX) return null;
  if (!/^[a-z0-9.-]+$/.test(raw) || !raw.includes('.') || /^\d+(\.\d+){3}$/.test(raw)) return null;
  return raw;
}

export function isOwnHost(host: string, extraOwnHosts: readonly string[] = []): boolean {
  const h = host.replace(/^www\./, '');
  return [...OWN_HOST_SUFFIXES, ...extraOwnHosts].some((own) => {
    const o = own.toLowerCase().split(':')[0].replace(/^www\./, '');
    return o !== '' && (h === o || h.endsWith(`.${o}`));
  });
}

/**
 * Path only, on the public site: `/tr…`, `/en…` or `/`. Query and hash are
 * cut; anything else (a QR page, a card link, an account page) is dropped.
 */
export function normalizeLandingPath(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let path = value.trim().split(/[?#]/)[0];
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (!/^[A-Za-z0-9/_.~%-]*$/.test(path)) return null;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/$/, '');
  if (!(path === '/' || /^\/(tr|en)(\/|$)/.test(path))) return null;
  if (/^\/(tr|en)\/(dashboard|onboarding|accept-invite)(\/|$)/.test(path)) return null;
  return path.slice(0, PATH_MAX);
}

const HOST_LABELS: Array<[RegExp, string]> = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yahoo\.com$/, 'yahoo'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'x'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, 'chatgpt'],
  [/(^|\.)perplexity\.ai$/, 'perplexity'],
  [/(^|\.)claude\.ai$/, 'claude'],
];

/** Referrer host → short source label ("www.google.com.tr" → "google"). */
export function hostLabel(host: string): string {
  const h = host.toLowerCase().replace(/^(www|m|l|lm|mobile)\./, '');
  for (const [re, label] of HOST_LABELS) if (re.test(h)) return label;
  return normalizeLabel(h) ?? 'direct';
}

/** Our own pages that bring sign-ups without a utm tag. */
export function pathLabel(path: string | null): string | null {
  if (!path) return null;
  const rest = path.replace(/^\/(tr|en)(?=\/|$)/, '') || '/';
  if (rest === '/solutions/qr-generator' || rest.startsWith('/solutions/qr-generator/')) return 'qr-generator';
  if (rest === '/blog' || rest.startsWith('/blog/')) return 'blog';
  return null;
}

/**
 * Raw touch → User fields. Source order: utm_source, then our own landing
 * page (QR generator, blog), then the external referrer's host, else "direct".
 */
export function resolveSignupAttribution(
  touch: SignupTouch | null | undefined,
  ownHosts: readonly string[] = [],
): SignupAttribution {
  const t = touch ?? {};
  const host = normalizeHost(t.referrerHost);
  const referrerHost = host && !isOwnHost(host, ownHosts) ? host : null;
  const landingPath = normalizeLandingPath(t.landingPath);
  const utmSource = normalizeLabel(t.source);
  // utm_source=instagram.com → instagram, like a referrer.
  const fromUtm = utmSource && normalizeHost(utmSource) ? hostLabel(utmSource) : utmSource;
  const signupSource =
    fromUtm || pathLabel(landingPath) || (referrerHost ? hostLabel(referrerHost) : null) || 'direct';
  return {
    signupSource,
    signupMedium: normalizeLabel(t.medium),
    signupCampaign: normalizeLabel(t.campaign),
    signupReferrerHost: referrerHost,
    signupLandingPath: landingPath,
  };
}

/** The touch the current page gives: utm values, external referrer host, path. */
export function touchFromLocation(input: {
  search: string;
  pathname: string;
  referrer: string;
  ownHost: string;
}): SignupTouch {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(input.search);
  } catch {
    params = new URLSearchParams();
  }
  const pick = (k: string) => {
    const v = params.get(k);
    return v && v.trim() ? v.trim().slice(0, 128) : undefined;
  };
  const host = normalizeHost(input.referrer);
  const external = host && !isOwnHost(host, [input.ownHost]) ? host : undefined;
  const touch: SignupTouch = {
    source: pick('utm_source'),
    medium: pick('utm_medium'),
    campaign: pick('utm_campaign'),
    referrerHost: external,
    landingPath: normalizeLandingPath(input.pathname) ?? undefined,
  };
  return Object.fromEntries(Object.entries(touch).filter(([, v]) => v !== undefined)) as SignupTouch;
}

/** Stored JSON → touch, or null when missing, malformed or older than 30 days. */
export function parseStoredTouch(raw: string | null, now: number): SignupTouch | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoredTouch>;
    if (!data || data.v !== 1 || typeof data.at !== 'number') return null;
    if (now - data.at > SIGNUP_SOURCE_TTL_MS || data.at > now + 60_000) return null;
    const touch: SignupTouch = {};
    for (const key of ['source', 'medium', 'campaign', 'referrerHost', 'landingPath'] as const) {
      const v = data[key];
      if (typeof v === 'string' && v) touch[key] = v.slice(0, 256);
    }
    return touch;
  } catch {
    return null;
  }
}

export function serializeTouch(touch: SignupTouch, now: number): string {
  const stored: StoredTouch = { v: 1, at: now, ...touch };
  return JSON.stringify(stored);
}

/** Does the touch carry anything worth keeping? */
export function hasTouchData(touch: SignupTouch): boolean {
  return Boolean(touch.source || touch.medium || touch.campaign || touch.referrerHost || touch.landingPath);
}

// ─── Browser helpers ──────────────────────────────────────────────────

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Write the first touch unless a fresh one is already stored (first touch wins). */
export function rememberFirstTouch(touch: SignupTouch, now = Date.now()): void {
  const storage = safeStorage();
  if (!storage || !hasTouchData(touch)) return;
  try {
    if (parseStoredTouch(storage.getItem(SIGNUP_SOURCE_STORAGE_KEY), now)) return;
    storage.setItem(SIGNUP_SOURCE_STORAGE_KEY, serializeTouch(touch, now));
  } catch {
    /* private mode / quota */
  }
}

/** True when the visitor's cookie choice allows keeping the first touch (analytics or marketing). */
export function signupConsentAllows(consent: CookieConsentState | null | undefined = readCookieConsent()): boolean {
  return Boolean(consent && (consent.analytics || consent.marketing));
}

/** Deletes the stored first touch (consent withdrawn). */
export function forgetFirstTouch(): void {
  try {
    safeStorage()?.removeItem(SIGNUP_SOURCE_STORAGE_KEY);
  } catch {
    /* private mode */
  }
}

/**
 * What the register request sends: the stored first touch while analytics or
 * marketing consent is still given (`consentAllows`), or, without one, what
 * this page's own URL and referrer give (needs no storage).
 */
export function signupTouchForRegister(consentAllows = signupConsentAllows()): SignupTouch | undefined {
  if (typeof window === 'undefined') return undefined;
  const now = Date.now();
  const storage = safeStorage();
  let stored: SignupTouch | null = null;
  if (consentAllows) {
    try {
      stored = parseStoredTouch(storage?.getItem(SIGNUP_SOURCE_STORAGE_KEY) ?? null, now);
    } catch {
      stored = null;
    }
  }
  if (stored && hasTouchData(stored)) return stored;
  const own = touchFromLocation({
    search: window.location.search,
    pathname: window.location.pathname,
    referrer: document.referrer,
    ownHost: window.location.hostname,
  });
  return hasTouchData(own) ? own : undefined;
}
