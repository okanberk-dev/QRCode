/**
 * "Yakındaki işletmeler" on the Google Business Profile page (CLAUDE.md §66):
 * the linked place and up to 5 popular places of the same kind within
 * 1.5 km, with their Google rating and review count.
 *
 * Compliance (§5.1.2): Places content is fetched live, shown with a visible
 * "Google Maps" attribution and never stored (no DB, no log, no Sentry, no
 * browser storage — only React memory on the client). Two billed calls per
 * run (Place Details + Nearby Search), each reserved against the Postgres
 * daily counters before the request. Runs only from an explicit button.
 *
 * No prisma import: the types and pure helpers are used by the client card.
 */
import { PLACES_API_BASE, classifyPlacesError, extractPlacesErrorMeta, type PlacesFailureInfo } from '@/lib/google-places';

export const COMPETITOR_RADIUS_M = 1500;
export const COMPETITOR_MAX = 5;
/** Nearby Search returns at most 20; ask for a few more than shown (own place may be among them). */
const NEARBY_REQUEST_COUNT = 10;

/** Own place: location + kind + rating (Enterprise SKU, like the profile call). */
export const COMPETITOR_SELF_FIELD_MASK = [
  'id',
  'displayName',
  'location',
  'primaryType',
  'primaryTypeDisplayName',
  'types',
  'rating',
  'userRatingCount',
].join(',');

export const COMPETITOR_NEARBY_FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
  'places.primaryTypeDisplayName',
  'places.businessStatus',
].join(',');

/**
 * Place types Nearby Search accepts (Places API (New) "Table A"), the ones a
 * Buaze business can be. A place whose primary type is not here is matched by
 * its first listed type that is, then by the business's sector.
 */
export const COMPETITOR_TYPES = new Set<string>([
  // food & drink
  'restaurant', 'cafe', 'coffee_shop', 'bar', 'pub', 'wine_bar', 'bakery', 'meal_takeaway', 'meal_delivery',
  'fast_food_restaurant', 'pizza_restaurant', 'hamburger_restaurant', 'steak_house', 'seafood_restaurant',
  'turkish_restaurant', 'breakfast_restaurant', 'brunch_restaurant', 'dessert_shop', 'dessert_restaurant',
  'ice_cream_shop', 'sandwich_shop', 'vegan_restaurant', 'vegetarian_restaurant', 'italian_restaurant',
  'japanese_restaurant', 'sushi_restaurant', 'chinese_restaurant', 'mediterranean_restaurant',
  'middle_eastern_restaurant', 'greek_restaurant', 'tea_house', 'juice_shop', 'fine_dining_restaurant',
  'barbecue_restaurant', 'bar_and_grill', 'diner', 'donut_shop', 'chocolate_shop', 'confectionery', 'deli',
  // lodging
  'lodging', 'hotel', 'motel', 'hostel', 'bed_and_breakfast', 'guest_house', 'resort_hotel', 'inn',
  // health & beauty
  'dentist', 'dental_clinic', 'doctor', 'physiotherapist', 'skin_care_clinic', 'veterinary_care', 'pharmacy',
  'beauty_salon', 'hair_salon', 'hair_care', 'barber_shop', 'nail_salon', 'spa', 'massage', 'wellness_center',
  // shops & other
  'gym', 'fitness_center', 'store', 'clothing_store', 'shoe_store', 'jewelry_store', 'florist', 'gift_shop',
  'book_store', 'supermarket', 'grocery_store', 'convenience_store', 'car_wash', 'car_repair',
]);

const SECTOR_FALLBACK: Record<string, string> = {
  food: 'restaurant',
  delivery: 'restaurant',
  hospitality: 'lodging',
  clinic: 'doctor',
  spa: 'beauty_salon',
  retail: 'store',
  fitness: 'gym',
};

/** The type to search for, or null when none fits. */
export function pickCompetitorType(
  primaryType: string | null | undefined,
  types: readonly string[] | null | undefined,
  sector: string | null | undefined,
): string | null {
  if (primaryType && COMPETITOR_TYPES.has(primaryType)) return primaryType;
  for (const t of types ?? []) if (COMPETITOR_TYPES.has(t)) return t;
  return (sector && SECTOR_FALLBACK[sector]) || null;
}

/** Great-circle distance in metres. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

// ─── shapes ──────────────────────────────────────────────────────────────

export interface CompetitorPlace {
  id: string;
  name: string;
  rating: number | null;
  reviewCount: number | null;
  mapsUrl: string | null;
  category: string | null;
  distanceM: number | null;
}

export interface CompetitorSelf {
  id: string;
  name: string;
  rating: number | null;
  reviewCount: number | null;
  category: string | null;
}

export interface CompetitorComparison {
  self: CompetitorSelf;
  places: CompetitorPlace[];
  /** Average rating / review count of the shown places (null without data). */
  avgRating: number | null;
  avgReviews: number | null;
  /** 1-based position of the business by rating among self + shown places; null without a rating. */
  ratingRank: number | null;
  total: number;
  ratingDelta: number | null;
  reviewsDelta: number | null;
}

export type CompetitorsState = 'ok' | 'not_linked' | 'unavailable' | 'no_type' | 'none' | 'error';
export type CompetitorsErrorReason = 'upstream' | 'limit_restaurant' | 'limit_global';

export interface CompetitorsResponse {
  state: CompetitorsState;
  radiusM: number;
  comparison?: CompetitorComparison;
  error?: { reason: CompetitorsErrorReason; retryAfterSeconds?: number };
}

// ─── normalisers (defensive: Google JSON is untrusted input) ────────────

const asObject = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const str = (v: unknown, max = 200): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const displayText = (v: unknown, max = 200): string | null => str(asObject(v)?.text, max);
const latLng = (v: unknown): { lat: number; lng: number } | null => {
  const o = asObject(v);
  const lat = num(o?.latitude);
  const lng = num(o?.longitude);
  return lat === null || lng === null ? null : { lat, lng };
};
const httpsUrl = (v: unknown): string | null => {
  const s = str(v, 2048);
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
};
const clampRating = (v: number | null) => (v === null ? null : Math.max(0, Math.min(5, Math.round(v * 10) / 10)));
const clampCount = (v: number | null) => (v === null ? null : Math.max(0, Math.round(v)));

export interface SelfDetails {
  self: CompetitorSelf;
  location: { lat: number; lng: number } | null;
  primaryType: string | null;
  types: string[];
}

export function normalizeSelfDetails(raw: unknown, placeId: string): SelfDetails {
  const o = asObject(raw) ?? {};
  const types = Array.isArray(o.types) ? o.types.filter((t): t is string => typeof t === 'string').slice(0, 30) : [];
  return {
    self: {
      id: str(o.id, 512) ?? placeId,
      name: displayText(o.displayName) ?? '',
      rating: clampRating(num(o.rating)),
      reviewCount: clampCount(num(o.userRatingCount)),
      category: displayText(o.primaryTypeDisplayName, 80),
    },
    location: latLng(o.location),
    primaryType: str(o.primaryType, 80),
    types,
  };
}

export function normalizeNearby(raw: unknown, origin: { lat: number; lng: number } | null): CompetitorPlace[] {
  const list = asObject(raw)?.places;
  if (!Array.isArray(list)) return [];
  const out: CompetitorPlace[] = [];
  for (const item of list.slice(0, 20)) {
    const o = asObject(item);
    const id = str(o?.id, 512);
    const name = displayText(o?.displayName);
    if (!o || !id || !name) continue;
    if (o.businessStatus === 'CLOSED_PERMANENTLY') continue;
    const loc = latLng(o.location);
    out.push({
      id,
      name,
      rating: clampRating(num(o.rating)),
      reviewCount: clampCount(num(o.userRatingCount)),
      mapsUrl: httpsUrl(o.googleMapsUri),
      category: displayText(o.primaryTypeDisplayName, 80),
      distanceM: origin && loc ? distanceMeters(origin, loc) : null,
    });
  }
  return out;
}

/** Pure: drop the business itself, keep the top `max`, compute the summary. */
export function buildCompetitorComparison(
  self: CompetitorSelf,
  nearby: CompetitorPlace[],
  max = COMPETITOR_MAX,
): CompetitorComparison {
  const places = nearby.filter((p) => p.id !== self.id).slice(0, max);
  const rated = places.filter((p) => p.rating !== null);
  const counted = places.filter((p) => p.reviewCount !== null);
  const avgRating = rated.length > 0 ? Math.round((rated.reduce((s, p) => s + (p.rating ?? 0), 0) / rated.length) * 10) / 10 : null;
  const avgReviews = counted.length > 0 ? Math.round(counted.reduce((s, p) => s + (p.reviewCount ?? 0), 0) / counted.length) : null;
  const ratingRank =
    self.rating === null ? null : 1 + rated.filter((p) => (p.rating ?? 0) > (self.rating ?? 0)).length;
  return {
    self,
    places,
    avgRating,
    avgReviews,
    ratingRank,
    total: places.length + 1,
    ratingDelta: self.rating !== null && avgRating !== null ? Math.round((self.rating - avgRating) * 10) / 10 : null,
    reviewsDelta: self.reviewCount !== null && avgReviews !== null ? self.reviewCount - avgReviews : null,
  };
}

// ─── Google calls (never throw; machine codes only) ─────────────────────

interface FetchOpts {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

type CallOutcome = { ok: true; json: unknown } | ({ ok: false } & PlacesFailureInfo);

async function call(url: string, init: RequestInit, fieldMask: string, opts: FetchOpts): Promise<CallOutcome> {
  const apiKey = opts.apiKey ?? process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return { ok: false, code: 'FORBIDDEN', reason: 'NO_API_KEY' };
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, opts.timeoutMs ?? 6000);
  try {
    const res = await (opts.fetchImpl ?? fetch)(url, {
      ...init,
      headers: { ...(init.headers ?? {}), 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': fieldMask },
      signal: controller.signal,
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, code: classifyPlacesError(res.status, text), status: res.status, ...extractPlacesErrorMeta(text) };
    try {
      return { ok: true, json: JSON.parse(text) };
    } catch {
      return { ok: false, code: 'BAD_RESPONSE' };
    }
  } catch (err) {
    const aborted = timedOut || (err as { name?: string })?.name === 'AbortError';
    return { ok: false, code: aborted ? 'TIMEOUT' : 'NETWORK' };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSelfDetails(placeId: string, opts: FetchOpts = {}): Promise<({ ok: true } & SelfDetails) | ({ ok: false } & PlacesFailureInfo)> {
  const r = await call(
    `${PLACES_API_BASE}/places/${encodeURIComponent(placeId)}?languageCode=tr&regionCode=TR`,
    { method: 'GET' },
    COMPETITOR_SELF_FIELD_MASK,
    opts,
  );
  if (!r.ok) return r;
  return { ok: true, ...normalizeSelfDetails(r.json, placeId) };
}

export async function fetchNearbyPlaces(
  center: { lat: number; lng: number },
  type: string,
  opts: FetchOpts = {},
): Promise<{ ok: true; places: CompetitorPlace[] } | ({ ok: false } & PlacesFailureInfo)> {
  const r = await call(
    `${PLACES_API_BASE}/places:searchNearby`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        includedTypes: [type],
        maxResultCount: NEARBY_REQUEST_COUNT,
        rankPreference: 'POPULARITY',
        languageCode: 'tr',
        regionCode: 'TR',
        locationRestriction: {
          circle: { center: { latitude: center.lat, longitude: center.lng }, radius: COMPETITOR_RADIUS_M },
        },
      }),
    },
    COMPETITOR_NEARBY_FIELD_MASK,
    opts,
  );
  if (!r.ok) return r;
  return { ok: true, places: normalizeNearby(r.json, center) };
}
