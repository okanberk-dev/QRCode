import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  googleReviewPushMessage,
  lowRatingPushMessage,
  panelPushLocale,
  pushSnippet,
  teamMemberCovers,
  testPushMessage,
} from '../src/lib/panel-push';
import { panelPushScope } from '../src/components/dashboard/notifications/usePanelPush';

test('snippet: whitespace collapsed, cut with an ellipsis', () => {
  assert.equal(pushSnippet('  Yemek\n\nsoğuktu  '), 'Yemek soğuktu');
  const long = 'a'.repeat(200);
  const cut = pushSnippet(long, 90);
  assert.equal(cut.length, 90);
  assert.ok(cut.endsWith('…'));
  assert.equal(pushSnippet(null), '');
});

test('team member scope: null / empty = every business, else pinned ids only', () => {
  assert.equal(teamMemberCovers(null, 'r1'), true);
  assert.equal(teamMemberCovers([], 'r1'), true);
  assert.equal(teamMemberCovers(['r1', 'r2'], 'r1'), true);
  assert.equal(teamMemberCovers(['r2'], 'r1'), false);
  assert.equal(teamMemberCovers('r1', 'r1'), false);
});

test('low rating message: stars + comment, never the customer name, deep link to the review', () => {
  const msg = lowRatingPushMessage({
    locale: 'tr',
    restaurantId: 'rest_1',
    restaurantName: 'Örnek Kafe',
    feedbackId: 'fb_1',
    rating: 2,
    comment: 'Kahve soğuktu',
  });
  assert.equal(msg.title, 'Düşük puan · Örnek Kafe');
  assert.equal(msg.body, '2★ · Kahve soğuktu');
  assert.equal(msg.url, '/tr/dashboard/feedbacks?focus=fb_1&restaurantId=rest_1');
  assert.equal(msg.tag, 'feedback-fb_1');
  assert.ok(msg.url.startsWith('/') && !msg.url.startsWith('//'));

  const silent = lowRatingPushMessage({
    locale: 'en',
    restaurantId: 'r',
    restaurantName: 'Cafe',
    feedbackId: 'f',
    rating: 1,
    comment: null,
  });
  assert.match(silent.body, /^1★ · No comment/);
});

test('google message: tag per review (a resend replaces, not duplicates)', () => {
  const msg = googleReviewPushMessage({
    locale: 'tr',
    restaurantId: 'r1',
    restaurantName: 'Örnek Kafe',
    reviewId: 'g1',
    rating: 3,
    comment: 'Servis yavaştı',
  });
  assert.equal(msg.tag, 'google-g1');
  assert.equal(msg.url, '/tr/dashboard/google-reviews?restaurantId=r1');
  assert.equal(testPushMessage('en').url, '/en/dashboard');
  assert.equal(panelPushLocale('de'), 'tr');
});

test('service worker scope and the panel manifests agree', () => {
  for (const locale of ['tr', 'en'] as const) {
    const manifest = JSON.parse(readFileSync(`public/panel-${locale}.webmanifest`, 'utf8'));
    assert.equal(manifest.scope, panelPushScope(locale));
    assert.ok(String(manifest.start_url).startsWith(panelPushScope(locale)));
    for (const icon of manifest.icons) {
      assert.ok(readFileSync(`public${icon.src}`).length > 100, icon.src);
    }
  }
});

test('service worker: no fetch handler (pages always come from the network)', async () => {
  const mod = await import('../src/app/panel-sw.js/route');
  const res = mod.GET();
  const script = await res.text();
  assert.doesNotThrow(() => new Function(script));
  assert.doesNotMatch(script, /addEventListener\('fetch'/);
  assert.match(script, /addEventListener\('push'/);
  assert.equal(res.headers.get('Service-Worker-Allowed'), '/');
});
