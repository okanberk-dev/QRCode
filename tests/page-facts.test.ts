import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import PAGE_DATES from '../src/lib/seo/page-dates.generated.json';
import PAGE_IMAGES from '../src/lib/seo/page-images.generated.json';
import OG_IMAGES from '../src/lib/seo/og-images.generated.json';
import PUBLIC_ROUTES from '../src/lib/seo/public-routes.generated.json';
import { SITE_IMAGES, siteImage, type SiteImageName } from '../src/components/marketing/ritim/media';
import { LEGAL_PUBLIC_PAGES, legalLinkHref, legalPagePath } from '../src/lib/legal/public-pages';

/**
 * The generated page facts (dates, pictures, share pictures) feed the sitemap,
 * the structured data and the share cards. These tests catch a page or a file
 * that was added, renamed or removed without running the generators
 * (CLAUDE.md §67).
 */
const ROOT = path.resolve(__dirname, '..');
const LOCALES = ['tr', 'en'] as const;
const names = Object.keys(SITE_IMAGES) as SiteImageName[];
const file = (src: string) => path.join(ROOT, 'public', src);

const legalSlugs = new Set(LEGAL_PUBLIC_PAGES.flatMap((page) => [page.slug.tr, page.slug.en]));

test('every marketing page has a change date; legal texts take theirs from the database', () => {
  for (const route of PUBLIC_ROUTES) {
    const date = (PAGE_DATES as Record<string, string>)[route];
    if (legalSlugs.has(route)) assert.equal(date, undefined, `a legal page with a git date: "/${route}"`);
    else assert.match(date ?? '', /^\d{4}-\d{2}-\d{2}$/, `no date for "/${route}": run scripts/generate-page-facts.mjs`);
  }
});

test('page pictures name real pages and registered pictures', () => {
  for (const [route, pictures] of Object.entries(PAGE_IMAGES)) {
    assert.ok(PUBLIC_ROUTES.includes(route), `not a public page: "/${route}"`);
    for (const name of pictures) assert.ok(name in SITE_IMAGES, `unknown picture "${name}" on "/${route}"`);
  }
});

test('registered pictures exist at their registered size, with alt text in both languages', async () => {
  for (const name of names) {
    for (const locale of LOCALES) {
      const image = siteImage(name, locale);
      assert.ok(image.alt.length >= 20, `alt text too short: ${name} (${locale})`);
      assert.ok(fs.existsSync(file(image.src)), `missing file: ${image.src}`);
      const { width, height } = await sharp(file(image.src)).metadata();
      assert.deepEqual([width, height], [image.width, image.height], `size differs from the registry: ${image.src}`);
    }
  }
});

test('no picture file is left without a page', () => {
  const known = new Set(names.flatMap((name) => LOCALES.map((locale) => siteImage(name, locale).src)));
  for (const dir of ['images/site', 'images/site/en']) {
    for (const entry of fs.readdirSync(file(dir))) {
      if (!entry.endsWith('.jpg')) continue;
      assert.ok(known.has(`/${dir}/${entry}`), `unregistered picture: /${dir}/${entry}`);
    }
  }
});

test('share pictures and their list match in both languages', () => {
  for (const locale of LOCALES) {
    const files = fs.readdirSync(file(`images/og/${locale}`)).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4));
    assert.deepEqual(files.sort(), [...OG_IMAGES].sort(), `run scripts/generate-og-images.mjs (${locale})`);
  }
});

test('every page except the legal texts has its own share picture', () => {
  for (const route of PUBLIC_ROUTES) {
    if (legalSlugs.has(route)) continue;
    const key = route.replace(/\//g, '-') || 'home';
    assert.ok(OG_IMAGES.includes(key), `no share picture for "/${route}"`);
  }
});

test('legal documents: one page each, and links inside documents reach it', () => {
  const keys = LEGAL_PUBLIC_PAGES.map((page) => page.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const page of LEGAL_PUBLIC_PAGES) {
    for (const locale of LOCALES) {
      assert.ok(PUBLIC_ROUTES.includes(page.slug[locale]), `no page for ${page.key} (${locale})`);
      assert.equal(legalLinkHref(`/${page.key}`, locale), `/${locale}${legalPagePath(page.key, locale)}`);
    }
  }
  assert.equal(legalLinkHref('/gizlilik', 'en'), '/en/privacy');
  assert.equal(legalLinkHref('/contact', 'tr'), '/tr/contact');
  // Whatever is typed in a document, the link stays on this site.
  assert.equal(legalLinkHref('javascript:alert("1")', 'tr'), '/tr/javascript:alert(%221%22)');
  assert.equal(legalLinkHref('//evil.example', 'en'), '/en//evil.example');
});
