#!/usr/bin/env node
// Writes two small files the sitemap and the structured data read:
//
//   src/lib/seo/page-dates.generated.json   the day each marketing page last changed (git)
//   src/lib/seo/page-images.generated.json  the registry pictures each page shows
//
// The dates feed <lastmod> and schema.org `dateModified`, so both say
// something true (stamping every row with "now" teaches Google to ignore
// lastmod); the pictures feed the sitemap's <image:image> rows.
//
// Run it before committing a content change: a page with uncommitted edits
// gets today's date. Without git (Docker build) the committed dates are kept.
//
// Usage: node scripts/generate-page-facts.mjs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkPublicRoutes } from './generate-public-routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATES = path.join(ROOT, 'src/lib/seo/page-dates.generated.json');
const IMAGES = path.join(ROOT, 'src/lib/seo/page-images.generated.json');
const REGISTRY = path.join(ROOT, 'src/components/marketing/ritim/media.ts');

const page = (route) => path.posix.join('src/app/[locale]', route, 'page.tsx');

// Copy that lives next to the page instead of in it.
const EXTRA = {
  '': ['src/components/marketing/home', 'src/components/marketing/heroes'],
  features: ['src/app/[locale]/features/_components'],
  solutions: ['src/app/[locale]/solutions/_components'],
  help: ['src/lib/help-articles.ts', 'src/lib/help-categories.ts'],
  pricing: ['src/lib/plan-catalog.ts', 'src/lib/module-addons.ts', 'src/components/marketing/PricingPlans.tsx'],
};

// Text-only files: they move the date, but their words are not picture names
// (the glossary has a term called "qr-menu").
const EXTRA_TEXT = {
  glossary: ['src/lib/glossary.ts'],
  faq: ['src/app/[locale]/faq/_content.ts'],
  integrations: ['src/components/marketing/commercial/review-platforms.ts'],
  roi: ['src/components/marketing/RoiCalculator.tsx'],
};

// A legal page is only a frame: its text and its date come from the database
// (src/app/sitemap.ts, LegalDocumentPage), so it gets no date here.
const isLegal = (route) => fs.readFileSync(path.join(ROOT, page(route)), 'utf8').includes('legalRoute(');

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function filesUnder(entry) {
  const full = path.join(ROOT, entry);
  if (!fs.existsSync(full)) return [];
  if (fs.statSync(full).isFile()) return [full];
  return fs.readdirSync(full, { recursive: true }).map((f) => path.join(full, String(f))).filter((f) => /\.tsx?$/.test(f));
}

const routes = walkPublicRoutes();

// ---- pictures: registry names quoted in the page's own source, or the
// picture the registry assigns to a feature / sector page
const media = fs.readFileSync(REGISTRY, 'utf8');
const registry = [...media.matchAll(/^ {2}'?([a-z0-9-]+)'?: \{$/gm)].map((m) => m[1]);
const assigned = (constant, prefix) => {
  const block = media.match(new RegExp(`export const ${constant}[^=]*= \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
  return [...block.matchAll(/'?([a-z-]+)'?: '([a-z0-9-]+)'/g)].map((m) => [`${prefix}/${m[1]}`, m[2]]);
};
const byRoute = new Map([...assigned('FEATURE_IMAGE', 'features'), ...assigned('SECTOR_IMAGE', 'solutions')]);
const images = {};
for (const route of routes) {
  const source = [page(route), ...(EXTRA[route] ?? [])].flatMap(filesUnder).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const quoted = new Set([...source.matchAll(/['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]));
  const found = registry.filter((name) => quoted.has(name) || byRoute.get(route) === name);
  if (found.length > 0) images[route] = found;
}
fs.writeFileSync(IMAGES, `${JSON.stringify(images, null, 2)}\n`);

// ---- dates
try {
  git('rev-parse', '--is-inside-work-tree');
} catch {
  console.log('[generate-page-facts] no git here, keeping the committed dates');
  process.exit(0);
}
// The oldest commits of a shallow clone claim every file that is older than
// them; their date says nothing about the page.
const shallowFile = path.join(ROOT, git('rev-parse', '--git-path', 'shallow'));
const cutOff = new Set(fs.existsSync(shallowFile) ? fs.readFileSync(shallowFile, 'utf8').split('\n').filter(Boolean) : []);
const today = new Date().toISOString().slice(0, 10);
const previous = fs.existsSync(DATES) ? JSON.parse(fs.readFileSync(DATES, 'utf8')) : {};
const dates = {};
const unknown = [];
for (const route of routes) {
  if (isLegal(route)) continue;
  const files = [page(route), ...(EXTRA[route] ?? []), ...(EXTRA_TEXT[route] ?? [])].map((f) => `:(literal)${f}`);
  const dirty = git('status', '--porcelain', '--', ...files) !== '';
  const [hash, day] = git('log', '-1', '--format=%H %cs', '--', ...files).split(' ');
  const date = dirty ? today : day && !cutOff.has(hash) ? day : previous[route];
  if (date) dates[route] = date;
  else unknown.push(route);
}
fs.writeFileSync(DATES, `${JSON.stringify(dates, null, 2)}\n`);
console.log(`[generate-page-facts] ${Object.keys(dates).length} dates, pictures for ${Object.keys(images).length} pages`);
if (unknown.length > 0) console.log(`[generate-page-facts] no date in this clone (fetch more history): ${unknown.join(', ')}`);
