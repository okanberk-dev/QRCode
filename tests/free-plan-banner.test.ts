import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freePlanBannerCopy } from '../src/lib/free-plan-banner';

/** Free-plan (Genel) banner at the top of the owner panel (CLAUDE.md §15.2). */

test('nothing on: Google only, the first modules by name, the rest as "other modules"', () => {
  const tr = freePlanBannerCopy([], 'tr');
  assert.equal(tr.lead, "Ücretsiz Genel paketi kullanıyorsunuz: yorumlar yalnız Google'a yönlendirilir.");
  assert.equal(tr.detail, "Menüyü, Pulse AI'ı, sadakat kartını ve diğer modülleri tek tek ekleyebilirsiniz.");
  assert.equal(tr.cta, 'Modül ekle');
  const en = freePlanBannerCopy([], 'en');
  assert.equal(en.lead, 'You are on the free General plan: reviews go to Google only.');
  assert.equal(en.detail, 'Add the menu, Pulse AI, the loyalty card and other modules one by one.');
});

test('a module already on is never offered', () => {
  const o = freePlanBannerCopy(['menu', 'pulseAi', 'aiAnalytics'], 'tr');
  assert.equal(o.detail, 'Sadakat kartını, Google dışı platformları ve anketleri tek tek ekleyebilirsiniz.');
  assert.doesNotMatch(o.detail ?? '', /Menü|Pulse/);
});

test('other platforms on: no "Google only"', () => {
  const o = freePlanBannerCopy(['externalPlatforms'], 'tr');
  assert.equal(o.lead, 'Ücretsiz Genel paketi kullanıyorsunuz.');
  assert.doesNotMatch(o.detail ?? '', /platform/);
});

test('one module left: no "one by one"; all on: no offer', () => {
  const one = freePlanBannerCopy(['menu', 'pulseAi', 'loyalty', 'externalPlatforms', 'surveys'], 'tr');
  assert.equal(one.detail, 'AI analitiği ekleyebilirsiniz.');
  assert.equal(freePlanBannerCopy(['menu', 'pulseAi', 'loyalty', 'externalPlatforms', 'surveys'], 'en').detail, 'Add AI analytics.');
  const all = freePlanBannerCopy(['menu', 'pulseAi', 'loyalty', 'externalPlatforms', 'surveys', 'aiAnalytics'], 'tr');
  assert.equal(all.detail, null);
  assert.equal(all.cta, 'Modüller');
});

test('unknown: nothing that might be wrong', () => {
  const o = freePlanBannerCopy(null, 'tr');
  assert.equal(o.lead, 'Ücretsiz Genel paketi kullanıyorsunuz.');
  assert.equal(o.detail, 'Modülleri tek tek ekleyebilirsiniz.');
});
