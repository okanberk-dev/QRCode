#!/usr/bin/env node
// Writes src/lib/seo/page-dates.generated.json: the day each public page's
// source last changed, taken from git. sitemap.xml uses it for <lastmod> and
// the pages for schema.org `dateModified`, so both say something true
// (stamping every row with "now" teaches Google to ignore lastmod).
//
// Run it before committing a content change: a page with uncommitted edits
// gets today's date. Without git (Docker build) the committed file is kept.
//
// Usage: node scripts/generate-page-dates.mjs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkPublicRoutes } from './generate-public-routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'src/lib/seo/page-dates.generated.json');

// Copy that lives next to the page instead of in it.
const EXTRA = {
  '': ['src/components/marketing/home', 'src/components/marketing/heroes'],
  features: ['src/app/[locale]/features/_components'],
  solutions: ['src/app/[locale]/solutions/_components'],
  help: ['src/lib/help-articles.ts', 'src/lib/help-categories.ts'],
  pricing: ['src/lib/plan-catalog.ts', 'src/lib/module-addons.ts'],
};

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

let today;
try {
  git('rev-parse', '--is-inside-work-tree');
  today = new Date().toISOString().slice(0, 10);
} catch {
  console.log('[generate-page-dates] no git here, keeping the committed dates');
  process.exit(0);
}

const previous = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, 'utf8')) : {};
const dates = {};
for (const route of walkPublicRoutes()) {
  const files = [path.posix.join('src/app/[locale]', route, 'page.tsx'), ...(EXTRA[route] ?? [])].map((f) => `:(literal)${f}`);
  const dirty = git('status', '--porcelain', '--', ...files) !== '';
  // A shallow clone knows no date for old files; keep the one we had.
  dates[route] = dirty ? today : git('log', '-1', '--format=%cs', '--', ...files) || previous[route] || today;
}
fs.writeFileSync(OUTPUT, `${JSON.stringify(dates, null, 2)}\n`);
console.log(`[generate-page-dates] ${Object.keys(dates).length} pages`);
