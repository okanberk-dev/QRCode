import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_GROUPS } from '../src/lib/guide-tasks';
import { getStaticHelpArticle } from '../src/lib/help-articles';

/** Kılavuz (/dashboard/guide): every line leads somewhere, in both languages. */

const tasks = GUIDE_GROUPS.flatMap((g) => g.tasks);
const PANEL = join(process.cwd(), 'src/app/[locale]/dashboard');

test('ids are unique and every task has a page or an article', () => {
  const ids = tasks.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of tasks) assert.ok(t.path || t.article, t.id);
});

test('every page exists', () => {
  for (const t of tasks) {
    if (!t.path) continue;
    const path = t.path.split('?')[0];
    assert.ok(existsSync(join(PANEL, path, 'page.tsx')), `${t.id}: ${path}`);
  }
});

test('every article exists in Turkish and English', () => {
  for (const t of tasks) {
    if (!t.article) continue;
    for (const locale of ['tr', 'en'] as const) assert.ok(getStaticHelpArticle(locale, t.article), `${t.id}: ${locale}/${t.article}`);
  }
});

test('both languages say something, without arrows or glued facts', () => {
  for (const t of tasks) {
    for (const c of [t.tr, t.en]) {
      assert.ok(c.title.length > 3 && c.body.length > 20, t.id);
      assert.doesNotMatch(`${c.title} ${c.body}`, /→| · | — /, t.id);
    }
  }
});
