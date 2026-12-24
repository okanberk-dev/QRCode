import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freePlanBannerCopy } from '../src/lib/free-plan-banner';

/** Free-use banner at the top of the owner panel (CLAUDE.md §15.2). */

test('nothing on: the first modules by name, the rest as "other modules"', () => {
  const tr = freePlanBannerCopy([], 'tr');
  assert.equal(tr.lead, 'Hesabınız ücretsiz kullanımda.');
  assert.equal(tr.detail, "Menüyü, mesai takibini, Pulse AI'ı ve diğer modülleri bir paketle açabilirsiniz.");
  assert.equal(tr.cta, 'Paketleri gör');
  const en = freePlanBannerCopy([], 'en');
  assert.equal(en.lead, 'Your account is on free use.');
  assert.equal(en.detail, 'A plan opens the menu, staff hours, Pulse AI and other modules.');
  assert.equal(en.cta, 'See plans');
});

test('a module already on is never offered', () => {
  const o = freePlanBannerCopy(['menu', 'attendance', 'pulseAi', 'aiAnalytics'], 'tr');
  assert.equal(o.detail, 'Sadakat kartını, Google dışı platformları ve anketleri bir paketle açabilirsiniz.');
});

test('one module left; all on: nothing to open', () => {
  const rest = ['menu', 'attendance', 'pulseAi', 'loyalty', 'externalPlatforms', 'surveys'] as const;
  assert.equal(freePlanBannerCopy(rest, 'tr').detail, 'AI analitiği bir paketle açabilirsiniz.');
  assert.equal(freePlanBannerCopy(rest, 'en').detail, 'A plan opens AI analytics.');
  assert.equal(freePlanBannerCopy([...rest, 'aiAnalytics'], 'tr').detail, null);
});

test('unknown: nothing that might be wrong', () => {
  const o = freePlanBannerCopy(null, 'tr');
  assert.equal(o.lead, 'Hesabınız ücretsiz kullanımda.');
  assert.equal(o.detail, 'Diğer modülleri bir paketle açabilirsiniz.');
});
