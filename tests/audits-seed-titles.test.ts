/**
 * Hazır denetim şablonlarının adları: tohumlama şablonu ADIYLA bulur, bu yüzden
 * adları değiştiren göç ile `seed-runner.ts` aynı adları taşımalı (yoksa bir
 * sonraki tohumlama aynı şablonu ikinci kez açar).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const seed = readFileSync('src/lib/audits/seed-runner.ts', 'utf8');
const sql = readFileSync('prisma/migrations/20261222180000_audit_template_titles/migration.sql', 'utf8');

describe('ready-made audit template titles', () => {
  const pairs = [...sql.matchAll(/SET "title" = '([^']+)' .* AND "title" = '([^']+)';/g)].map((m) => ({
    next: m[1],
    prev: m[2],
  }));

  it('every rename ends at a title the seed uses, and the old one is gone', () => {
    assert.equal(pairs.length, 11);
    for (const { next, prev } of pairs) {
      assert.ok(seed.includes(`title: '${next}'`), next);
      assert.ok(!seed.includes(`title: '${prev}'`), prev);
    }
  });

  it('only the shared templates seeded by Buaze are touched', () => {
    const updates = sql.split('\n').filter((l) => l.startsWith('UPDATE'));
    for (const line of updates) {
      assert.match(line, /"restaurant_id" IS NULL AND "created_by" = 'seed'/);
    }
  });

  it('titles read as Turkish: no "quiz", no dash fragments', () => {
    const titles = [...seed.matchAll(/^ {4}title: '([^']+)'/gm)].map((m) => m[1]);
    assert.ok(titles.length > 20);
    for (const t of titles) assert.doesNotMatch(t, /quiz|—/i, t);
  });
});
