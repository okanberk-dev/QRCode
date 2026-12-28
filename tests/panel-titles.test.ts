// Every owner panel page names itself in the browser tab ("Yorumlar | Buaze").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { panelTitle } from '../src/lib/panel-title';

const ROOT = join(process.cwd(), 'src/app/[locale]/dashboard');

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? pages(join(dir, entry.name)) : entry.name === 'page.tsx' ? [join(dir, entry.name)] : [],
  );
}

test('no panel page is left with the generic title', () => {
  const missing = pages(ROOT).filter((page) => {
    const own = readFileSync(page, 'utf8');
    if (/generateMetadata|export const metadata/.test(own)) return false;
    // A page that runs in the browser gets its title from the folder's layout.
    const layout = page.replace(/page\.tsx$/, 'layout.tsx');
    if (existsSync(layout) && readFileSync(layout, 'utf8').includes('generateMetadata')) return false;
    // Old addresses that only forward draw nothing.
    return /return\s*\(?\s*</.test(own);
  });
  assert.deepEqual(missing.map((page) => page.slice(ROOT.length)), []);
});

test('panelTitle follows the language and keeps the page out of search', async () => {
  const meta = panelTitle('Yorumlar', 'Reviews');
  assert.equal((await meta({ params: Promise.resolve({ locale: 'tr' }) })).title, 'Yorumlar');
  assert.equal((await meta({ params: Promise.resolve({ locale: 'en' }) })).title, 'Reviews');
  assert.deepEqual((await meta({ params: Promise.resolve({ locale: 'tr' }) })).robots, { index: false, follow: false });
});
