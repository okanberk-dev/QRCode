/**
 * Free Google profile check (/solutions/google-profile-check) + onboarding hand-off.
 * Pure parts: the report, the sign-up link, the onboarding params, the
 * review-free field mask and the public budget counters (fake database).
 *
 * Run: npm test
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Prisma } from '@prisma/client';

import {
  buildProfileCheckReport,
  buildProfileCheckResult,
  normalizeProfileQuery,
  profileCheckSignupHref,
  readOnboardingPlaceParams,
} from '../src/lib/google-profile-check';
import {
  PLACES_DETAILS_FIELD_MASK,
  PLACES_PUBLIC_CHECK_FIELD_MASK,
  type PlacesProfile,
} from '../src/lib/google-places';
import {
  PLACES_PUBLIC_CAP_DEFAULTS,
  reservePublicPlacesCall,
  resolvePublicPlacesCap,
  type PlacesBudgetDb,
} from '../src/lib/google-places-budget';
import { safeNextPath } from '../src/lib/safe-next';

const PLACE_ID = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

function profile(over: Partial<PlacesProfile> = {}): PlacesProfile {
  return {
    v: 1,
    placeId: PLACE_ID,
    name: 'Moda Kahvecisi',
    address: 'Caferağa, Moda Cd. No:1, 34710 Kadıköy/İstanbul, Türkiye',
    mapsUri: 'https://maps.google.com/?cid=1',
    businessStatus: 'OPERATIONAL',
    category: 'Kafe',
    rating: 4.6,
    ratingCount: 128,
    phone: '0216 000 00 00',
    website: 'https://modakahve.example',
    hasOpeningHours: true,
    photoCount: 10,
    attributions: [],
    reviews: [],
    ...over,
  };
}

describe('buildProfileCheckReport', () => {
  it('a complete profile: six items, all done, no review tip', () => {
    const r = buildProfileCheckReport(profile());
    assert.equal(r.total, 6);
    assert.equal(r.done, 6);
    assert.equal(r.reviewTip, null);
    assert.ok(r.items.every((i) => i.help === null));
    assert.equal(r.items.find((i) => i.id === 'photos')?.value, '10+');
    assert.equal(r.items.find((i) => i.id === 'website')?.value, 'modakahve.example');
  });

  it('missing details carry formal next steps; zero photos and closed status are critical', () => {
    const r = buildProfileCheckReport(
      profile({ phone: null, website: null, hasOpeningHours: false, photoCount: 0, businessStatus: 'CLOSED_TEMPORARILY', category: null }),
    );
    assert.equal(r.done, 0);
    assert.equal(r.items.find((i) => i.id === 'photos')?.state, 'critical');
    assert.equal(r.items.find((i) => i.id === 'status')?.state, 'critical');
    assert.equal(r.items.find((i) => i.id === 'phone')?.state, 'todo');
    for (const item of r.items) {
      assert.ok(item.help, item.id);
      assert.doesNotMatch(item.help!, /\bsen\b|seni|ekle\.|\bdene\b/i, 'formal "siz" copy');
    }
  });

  it('a few photos is todo with the count; unknown status is left out', () => {
    const r = buildProfileCheckReport(profile({ photoCount: 2, businessStatus: 'UNKNOWN' }));
    assert.equal(r.total, 5);
    const photos = r.items.find((i) => i.id === 'photos');
    assert.equal(photos?.state, 'todo');
    assert.equal(photos?.value, '2');
    assert.equal(r.items.some((i) => i.id === 'status'), false);
  });

  it('review tip: none, few, enough', () => {
    assert.match(buildProfileCheckReport(profile({ ratingCount: null, rating: null })).reviewTip ?? '', /Henüz Google puanınız yok/);
    assert.match(buildProfileCheckReport(profile({ ratingCount: 4 })).reviewTip ?? '', /\(4\)/);
    assert.equal(buildProfileCheckReport(profile({ ratingCount: 10 })).reviewTip, null);
  });

  it('English copy', () => {
    const r = buildProfileCheckReport(profile({ phone: null }), 'en');
    assert.equal(r.items[0]!.label, 'Phone');
    assert.match(r.items[0]!.help ?? '', /Google Business Profile/);
  });

  it('the result carries no reviews and a zero count when Google sends none', () => {
    const res = buildProfileCheckResult(profile({ ratingCount: null, reviews: [] }));
    assert.equal(res.ratingCount, 0);
    assert.equal('reviews' in res, false);
    assert.equal(res.placeId, PLACE_ID);
  });
});

describe('sign-up hand-off', () => {
  it('builds a register link whose next path is a safe onboarding path with place and query', () => {
    const href = profileCheckSignupHref('tr', PLACE_ID, '  Moda   Kahvecisi Kadıköy ');
    const url = new URL(href, 'https://www.buaze.com');
    assert.equal(url.pathname, '/tr/auth/register');
    const next = url.searchParams.get('next');
    assert.ok(next && safeNextPath(next) === next);
    const params = readOnboardingPlaceParams(new URL(next!, 'https://www.buaze.com').search);
    assert.deepEqual(params, { placeId: PLACE_ID, query: 'Moda Kahvecisi Kadıköy' });
  });

  it('drops an invalid place id and an empty query', () => {
    const href = profileCheckSignupHref('en', 'bad id', ' ');
    const next = new URL(href, 'https://www.buaze.com').searchParams.get('next');
    assert.equal(next, '/en/onboarding');
  });

  it('readOnboardingPlaceParams rejects junk', () => {
    assert.deepEqual(readOnboardingPlaceParams('?place=<script>&q=a'), { placeId: null, query: null });
    assert.deepEqual(readOnboardingPlaceParams(''), { placeId: null, query: null });
  });

  it('normalizeProfileQuery collapses whitespace, strips control characters, caps at 180', () => {
    assert.equal(normalizeProfileQuery('a\u0000b   c'), 'a b c');
    assert.equal(normalizeProfileQuery('x'), null);
    assert.equal(normalizeProfileQuery(42), null);
    assert.equal(normalizeProfileQuery('y'.repeat(300))?.length, 180);
  });
});

describe('public check field mask', () => {
  it('is the details mask without reviews and attributions', () => {
    const mask = PLACES_PUBLIC_CHECK_FIELD_MASK.split(',');
    assert.ok(!mask.includes('reviews'));
    assert.ok(!mask.includes('attributions'));
    for (const field of ['rating', 'userRatingCount', 'photos', 'websiteUri', 'regularOpeningHours']) {
      assert.ok(mask.includes(field), field);
    }
    assert.equal(mask.length, PLACES_DETAILS_FIELD_MASK.split(',').length - 2);
  });
});

function fakeDb(caps: Map<string, number> = new Map()) {
  const store = new Map<string, number>();
  const keys: string[] = [];
  const db: PlacesBudgetDb = {
    $queryRaw: async (query: Prisma.Sql) => {
      const [key, limit] = query.values as [string, number];
      keys.push(key);
      caps.set(key, limit);
      const current = store.get(key) ?? 0;
      if (current >= limit) return [];
      store.set(key, current + 1);
      return [{ count: current + 1 }];
    },
  };
  return { db, keys };
}

describe('public Places budget', () => {
  const NOW = new Date('2026-12-14T10:00:00Z');

  it('defaults and env parsing (typo → 0, deny)', () => {
    assert.equal(resolvePublicPlacesCap('search', {}), PLACES_PUBLIC_CAP_DEFAULTS.search);
    assert.equal(resolvePublicPlacesCap('details', { PLACES_PUBLIC_DETAILS_DAILY_CAP: '5' }), 5);
    assert.equal(resolvePublicPlacesCap('search', { PLACES_PUBLIC_SEARCH_DAILY_CAP: 'abc' }), 0);
  });

  it('reserves the public counter, then the global one', async () => {
    const { db, keys } = fakeDb();
    const r = await reservePublicPlacesCall('search', { db, now: NOW, env: {} });
    assert.equal(r.allowed, true);
    assert.deepEqual(keys, ['search:p:2026-12-14', 'search:g:2026-12-14']);
  });

  it('a full public counter denies without touching the global one', async () => {
    const { db, keys } = fakeDb();
    const env = { PLACES_PUBLIC_DETAILS_DAILY_CAP: '1' };
    assert.equal((await reservePublicPlacesCall('details', { db, now: NOW, env })).allowed, true);
    keys.length = 0;
    assert.equal((await reservePublicPlacesCall('details', { db, now: NOW, env })).allowed, false);
    assert.deepEqual(keys, ['details:p:2026-12-14']);
  });

  it('a public cap of 0 turns the tool off without a database call', async () => {
    const { db, keys } = fakeDb();
    const r = await reservePublicPlacesCall('search', { db, now: NOW, env: { PLACES_PUBLIC_SEARCH_DAILY_CAP: '0' } });
    assert.equal(r.allowed, false);
    assert.equal(keys.length, 0);
  });
});
