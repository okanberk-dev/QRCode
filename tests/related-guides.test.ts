import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FEATURE_GUIDES, SECTOR_GUIDES, type GuideSet } from '../src/lib/related-guides';
import { getStaticHelpArticle } from '../src/lib/help-articles';
import { isRetiredBlogPost } from '../src/lib/seo/retired-blog';
import { RELATED_SOLUTIONS_LIST } from '../src/lib/related-solutions';
import { FEATURE_CATALOG } from '../src/app/[locale]/features/_components/feature-catalog';

/** Every post of the site has a row in the cover migration, whichever seed or admin created it. */
const covers = readFileSync('prisma/migrations/20261222150000_blog_covers/migration.sql', 'utf8');
const knownPost = (locale: string, slug: string) => covers.includes(`('${locale}', '${slug}',`);

const sets: [string, GuideSet][] = [
  ...Object.entries(FEATURE_GUIDES).map(([k, v]) => [`features/${k}`, v] as [string, GuideSet]),
  ...Object.entries(SECTOR_GUIDES).map(([k, v]) => [`solutions/${k}`, v] as [string, GuideSet]),
];

test('guides point at help articles that exist in both languages', () => {
  for (const [page, set] of sets) {
    for (const slug of set.help) {
      assert.ok(getStaticHelpArticle('tr', slug), `${page}: no Turkish help article ${slug}`);
      assert.ok(getStaticHelpArticle('en', slug), `${page}: no English help article ${slug}`);
    }
  }
});

test('guides point at posts of the right language that are not redirected', () => {
  for (const [page, set] of sets) {
    for (const locale of ['tr', 'en'] as const) {
      // A subject no post covers has to be covered by the help center instead.
      assert.ok(set.posts[locale].length > 0 || set.help.length > 1, `${page}: no ${locale} post and too few help articles`);
      assert.equal(new Set(set.posts[locale]).size, set.posts[locale].length, `${page}: duplicate ${locale} post`);
      for (const slug of set.posts[locale]) {
        assert.ok(knownPost(locale, slug), `${page}: unknown ${locale} post ${slug}`);
        assert.ok(!isRetiredBlogPost(locale, slug), `${page}: ${slug} redirects`);
      }
    }
  }
});

test('guide lists belong to real pages, and every industry page has one', () => {
  const features = new Set(FEATURE_CATALOG.map((f) => f.path.split('/').pop()));
  for (const key of Object.keys(FEATURE_GUIDES)) assert.ok(features.has(key), `no feature page ${key}`);
  assert.deepEqual(Object.keys(SECTOR_GUIDES).sort(), RELATED_SOLUTIONS_LIST.map((s) => s.slug).sort());
});
