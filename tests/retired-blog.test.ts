import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RETIRED_BLOG_PATHS, isRetiredBlogPost } from '../src/lib/seo/retired-blog';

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
