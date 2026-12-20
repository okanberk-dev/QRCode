import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  COMPETITOR_NEARBY_FIELD_MASK,
  COMPETITOR_RADIUS_M,
  COMPETITOR_SELF_FIELD_MASK,
  buildCompetitorComparison,
  distanceMeters,
  fetchNearbyPlaces,
  fetchSelfDetails,
  normalizeNearby,
  normalizeSelfDetails,
  pickCompetitorType,
  type CompetitorPlace,
} from '../src/lib/google-competitors';

const place = (id: string, rating: number | null, reviewCount: number | null): CompetitorPlace => ({
  id,
  name: id,
  rating,
  reviewCount,
  mapsUrl: null,
  category: null,
  distanceM: null,
});

test('type: primary type when Nearby Search accepts it, then the listed types, then the sector', () => {
  assert.equal(pickCompetitorType('cafe', ['cafe', 'food'], 'food'), 'cafe');
  assert.equal(pickCompetitorType('kebab_shop', ['food', 'turkish_restaurant'], 'food'), 'turkish_restaurant');
  assert.equal(pickCompetitorType('something', ['point_of_interest'], 'clinic'), 'doctor');
  assert.equal(pickCompetitorType(null, [], 'legal'), null);
});

test('distance: roughly right for Istanbul streets', () => {
  const d = distanceMeters({ lat: 41.0, lng: 29.0 }, { lat: 41.009, lng: 29.0 });
  assert.ok(d > 990 && d < 1010, String(d));
});

test('normalisers drop closed places, non-https links and bad rows; clamp numbers', () => {
  const rows = normalizeNearby(
    {
      places: [
        { id: 'a', displayName: { text: 'A' }, rating: 4.56, userRatingCount: 120.4, googleMapsUri: 'https://maps.google.com/?cid=1', location: { latitude: 41, longitude: 29 } },
        { id: 'b', displayName: { text: 'B' }, businessStatus: 'CLOSED_PERMANENTLY' },
        { id: 'c', displayName: { text: 'C' }, rating: 9, googleMapsUri: 'javascript:alert(1)' },
        { displayName: { text: 'no id' } },
      ],
    },
    { lat: 41, lng: 29 },
  );
  assert.deepEqual(rows.map((r) => r.id), ['a', 'c']);
  assert.equal(rows[0].rating, 4.6);
  assert.equal(rows[0].reviewCount, 120);
  assert.equal(rows[0].distanceM, 0);
  assert.equal(rows[1].rating, 5);
  assert.equal(rows[1].mapsUrl, null);

  const self = normalizeSelfDetails({ displayName: { text: 'Kafe' }, location: { latitude: 41, longitude: 29 }, types: ['cafe', 3] }, 'pid');
  assert.equal(self.self.id, 'pid');
  assert.deepEqual(self.types, ['cafe']);
  assert.deepEqual(self.location, { lat: 41, lng: 29 });
});

test('comparison: own place removed, top 5 kept, rank and deltas', () => {
  const self = { id: 'me', name: 'Me', rating: 4.4, reviewCount: 100, category: null };
  const nearby = [place('me', 4.4, 100), place('a', 4.8, 400), place('b', 4.2, 200), place('c', null, null), place('d', 4.6, 50), place('e', 4.0, 10), place('f', 3.9, 5)];
  const c = buildCompetitorComparison(self, nearby);
  assert.deepEqual(c.places.map((p) => p.id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(c.total, 6);
  // rated: 4.8, 4.2, 4.6, 4.0 → avg 4.4; two are higher than 4.4 → rank 3.
  assert.equal(c.avgRating, 4.4);
  assert.equal(c.ratingRank, 3);
  assert.equal(c.ratingDelta, 0);
  assert.equal(c.avgReviews, 165);
  assert.equal(c.reviewsDelta, -65);
});

test('calls: field masks, radius, type and key header; failures carry codes only', async () => {
  const seen: Array<{ url: string; init: RequestInit }> = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    if (url.includes('searchNearby')) {
      return new Response(JSON.stringify({ places: [{ id: 'x', displayName: { text: 'X' } }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'pid', displayName: { text: 'Me' }, location: { latitude: 41, longitude: 29 } }), { status: 200 });
  }) as unknown as typeof fetch;

  const self = await fetchSelfDetails('pid', { apiKey: 'k', fetchImpl: fakeFetch });
  assert.equal(self.ok, true);
  const nearby = await fetchNearbyPlaces({ lat: 41, lng: 29 }, 'cafe', { apiKey: 'k', fetchImpl: fakeFetch });
  assert.equal(nearby.ok, true);

  const headers0 = seen[0].init.headers as Record<string, string>;
  assert.equal(headers0['X-Goog-FieldMask'], COMPETITOR_SELF_FIELD_MASK);
  assert.equal(headers0['X-Goog-Api-Key'], 'k');
  const headers1 = seen[1].init.headers as Record<string, string>;
  assert.equal(headers1['X-Goog-FieldMask'], COMPETITOR_NEARBY_FIELD_MASK);
  const body = JSON.parse(String(seen[1].init.body));
  assert.deepEqual(body.includedTypes, ['cafe']);
  assert.equal(body.locationRestriction.circle.radius, COMPETITOR_RADIUS_M);

  const failing = (async () => new Response('{"error":{"status":"RESOURCE_EXHAUSTED"}}', { status: 429 })) as unknown as typeof fetch;
  const r = await fetchNearbyPlaces({ lat: 41, lng: 29 }, 'cafe', { apiKey: 'k', fetchImpl: failing });
  assert.equal(r.ok, false);
  const noKey = await fetchSelfDetails('pid', { apiKey: '', fetchImpl: fakeFetch });
  assert.equal(noKey.ok, false);
});

test('Places content is never written: the route and the module have no writes', () => {
  for (const path of [
    'src/lib/google-competitors.ts',
    'src/app/api/restaurants/[id]/google/places/competitors/route.ts',
    'src/components/dashboard/google/GoogleCompetitorsCard.tsx',
  ]) {
    const src = readFileSync(path, 'utf8');
    assert.doesNotMatch(src, /\.(create|update|upsert|createMany|updateMany)\(/, path);
    assert.doesNotMatch(src, /localStorage|sessionStorage|indexedDB/, path);
  }
});
