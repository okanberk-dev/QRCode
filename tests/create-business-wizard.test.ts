import test from 'node:test';
import assert from 'node:assert/strict';
import {
  businessSlugCandidates,
  businessSlugFrom,
  getCreateBusinessPlatformIds,
  isValidBusinessSlug,
} from '../src/lib/create-business-wizard';

test('isValidBusinessSlug accepts canonical lowercase slugs', () => {
  assert.equal(isValidBusinessSlug('maya-klinik'), true);
  assert.equal(isValidBusinessSlug('restoran-42'), true);
});

test('isValidBusinessSlug rejects empty, uppercase, and repeated separators', () => {
  assert.equal(isValidBusinessSlug(''), false);
  assert.equal(isValidBusinessSlug('Maya'), false);
  assert.equal(isValidBusinessSlug('maya--klinik'), false);
  assert.equal(isValidBusinessSlug('-maya'), false);
});

test('getCreateBusinessPlatformIds hides food delivery platforms for clinics', () => {
  const clinicPlatforms = getCreateBusinessPlatformIds('Klinik');
  assert.deepEqual(clinicPlatforms, ['google', 'yandex']);
});

test('getCreateBusinessPlatformIds keeps food delivery platforms for restaurants', () => {
  const restaurantPlatforms = getCreateBusinessPlatformIds('Restoran');
  assert.equal(restaurantPlatforms.includes('google'), true);
  assert.equal(restaurantPlatforms.includes('getir'), true);
  assert.equal(restaurantPlatforms.includes('yemeksepeti'), true);
  assert.equal(restaurantPlatforms.includes('trendyol'), true);
});

test('the page address comes from the name and is always a valid slug', () => {
  assert.equal(businessSlugFrom('Çiğdem’in Köşesi & IŞIK Kafe'), 'cigdem-in-kosesi-isik-kafe');
  assert.equal(businessSlugFrom('  Café Olé  '), 'cafe-ole');
  assert.equal(businessSlugFrom('東京'), '');
  const long = businessSlugFrom('çok uzun bir işletme adı '.repeat(12));
  assert.ok(isValidBusinessSlug(long) && long.length <= 54, long);
});

test('a taken address gets a number, then a random ending', () => {
  const list = businessSlugCandidates('Moda Kahve', () => 0.5);
  assert.deepEqual(list.slice(0, 3), ['moda-kahve', 'moda-kahve-2', 'moda-kahve-3']);
  assert.match(list[list.length - 1], /^moda-kahve-[a-z0-9]{5}$/);
  assert.ok(list.every(isValidBusinessSlug));
  // A name without a single usable letter never claims the bare word.
  assert.match(businessSlugCandidates('東京', () => 0.5)[0], /^isletme-[a-z0-9]{5}$/);
});
