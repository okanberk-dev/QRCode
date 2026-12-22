import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RETIRED_BLOG_PATHS, isRetiredBlogPost } from '../src/lib/seo/retired-blog';
import { BLOG_TRANSLATION_PAIRS, resolveBlogPair } from '../src/lib/blog-translation-pairs-static';

test('retired blog list matches the per-locale blog redirects in next.config.ts', () => {
  const config = readFileSync('next.config.ts', 'utf8');
  const sources = [...config.matchAll(/source: '(\/(?:tr|en)\/blog\/[a-z0-9-]+)'/g)].map((m) => m[1]);
  assert.ok(sources.length > 0);
  for (const path of RETIRED_BLOG_PATHS) {
    assert.ok(sources.includes(path), `${path} is hidden from the lists but has no redirect`);
  }
  // A redirected address must not stay in the lists either (rss.xml and other
  // non-article sources never match the pattern above).
  for (const source of sources) {
    assert.ok(RETIRED_BLOG_PATHS.has(source), `${source} redirects but is still listed`);
  }
});

test('isRetiredBlogPost is per locale', () => {
  assert.equal(isRetiredBlogPost('tr', 'handling-negative-customer-reviews'), true);
  assert.equal(isRetiredBlogPost('en', 'handling-negative-customer-reviews'), false);
});
test('older post pairs name each address once and never a redirected one', () => {
  const seen = new Set<string>();
  for (const pair of BLOG_TRANSLATION_PAIRS) {
    for (const locale of ['tr', 'en'] as const) {
      const path = `/${locale}/blog/${pair[locale]}`;
      assert.ok(!seen.has(path), `listed twice: ${path}`);
      seen.add(path);
      assert.equal(isRetiredBlogPost(locale, pair[locale]), false, `redirects: ${path}`);
    }
    assert.equal(resolveBlogPair(pair.tr, 'tr', 'en'), pair.en);
    assert.equal(resolveBlogPair(pair.en, 'en', 'tr'), pair.tr);
  }
});
