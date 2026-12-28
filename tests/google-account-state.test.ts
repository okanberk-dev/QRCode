import { test } from 'node:test';
import assert from 'node:assert/strict';
import { googleAccountState, locationForListing, type GoogleAccountStatus } from '../src/lib/google-account-state';

const base: GoogleAccountStatus = {
  googleReviewManagementEnabled: true,
  oauthConfigured: true,
  connected: false,
  selectedLocation: null,
  replyAvailability: 'available',
};
const state = (over: Partial<GoogleAccountStatus> = {}) => googleAccountState({ ...base, ...over });

test('one word per account', () => {
  assert.equal(state(), 'connect');
  assert.equal(state({ replyAvailability: undefined }), 'connect', 'an older server');
  assert.equal(state({ connected: true }), 'pick_location');
  assert.equal(state({ connected: true, selectedLocation: { title: 'x' } }), 'ready');
  assert.equal(state({ replyAvailability: 'coming_soon' }), 'coming_soon');
  assert.equal(state({ replyAvailability: 'not_provisioned' }), 'unavailable');
  assert.equal(state({ replyAvailability: 'disabled' }), 'unavailable');
  assert.equal(state({ googleReviewManagementEnabled: false }), 'plan_off');
  assert.equal(state({ googleReviewManagementEnabled: false, connected: true, selectedLocation: {} }), 'plan_off');
  assert.equal(state({ oauthConfigured: false }), 'feature_off');
  // Someone already signed in keeps their inbox even if new sign-ins are closed.
  assert.equal(state({ connected: true, selectedLocation: {}, replyAvailability: 'disabled' }), 'ready');
});

test('the location is chosen for the owner only when it is exactly their listing', () => {
  const a = { placeId: 'A' };
  const b = { placeId: 'B' };
  assert.equal(locationForListing([a, b], 'B'), b);
  assert.equal(locationForListing([a, b], 'C'), null);
  assert.equal(locationForListing([a, b], null), null);
  assert.equal(locationForListing([{ placeId: null }], null), null);
  assert.equal(locationForListing([b, { placeId: 'B' }], 'B'), null, 'two of the same');
});
