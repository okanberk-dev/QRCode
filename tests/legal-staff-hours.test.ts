import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getLegalTemplateDefault } from '../src/lib/legal/templates';
import type { LegalDocumentKey } from '../src/lib/legal/keys';

/**
 * Staff hours in the legal documents (CLAUDE.md §68). Published copies live in
 * the database, so the sentences of the templates and of the migration that
 * brings them to published copies have to be the same.
 */
const SQL = readFileSync('prisma/migrations/20261223100000_dpa_staff_hours/migration.sql', 'utf8');

const sqlQuote = (text: string) => text.replace(/'/g, "''");

/** `'it''s' || E'\n' || 'two lines'` → text. */
function sqlText(expression: string): string {
  const parts = [...expression.matchAll(/E'\\n'|'((?:[^']|'')*)'/g)];
  return parts.map((m) => (m[1] === undefined ? '\n' : m[1].replace(/''/g, "'"))).join('');
}

interface Change {
  key: LegalDocumentKey;
  column: 'content' | 'description';
  before: string;
  after: string;
  /** Skips a copy that already has the new text. */
  guarded: boolean;
}

const changes: Change[] = SQL.split(/;\n/).flatMap((statement) => {
  const m = /SET "(content|description)" = replace\("\1",\n {2}(.+),\n {2}(.+)\)\nWHERE "key" = '([a-z-]+)'/.exec(statement);
  if (!m) return [];
  const after = sqlText(m[3]);
  return [
    {
      column: m[1] as Change['column'],
      before: sqlText(m[2]),
      after,
      key: m[4] as LegalDocumentKey,
      guarded: statement.includes(' = 0') && sqlText(statement.slice(statement.lastIndexOf('position('))).startsWith(after),
    },
  ];
});

test('every statement of the migration was read', () => {
  assert.equal(changes.length, SQL.match(/^UPDATE /gm)?.length);
  assert.ok(changes.length > 20);
});

test('templates and migration carry the same sentences', () => {
  for (const { key, column, before, after } of changes) {
    const texts = (['tr', 'en'] as const).map((locale) => getLegalTemplateDefault(key, locale)[column]);
    assert.equal(texts.filter((text) => text.includes(after)).length, 1, `${key}: ${after.slice(0, 80)}`);
    if (!after.includes(before)) assert.ok(!texts.some((text) => text.includes(before)), `${key} still says: ${before}`);
  }
});

test('a copy that already has the new text is left alone', () => {
  for (const { before, after, guarded } of changes) {
    assert.ok(SQL.includes(`position('${sqlQuote(before)}' in`), before);
    if (after.includes(before)) assert.ok(guarded, `no guard for: ${before}`);
  }
});

test('the processing agreement names staff and what is kept about them', () => {
  const scope = { tr: /Kapsam \(çalışanlar\):\*\*(.+)/, en: /Scope \(staff\):\*\*(.+)/ };
  const data = {
    tr: ['personel numarası', 'telefon numarası', 'giriş ve çıkış saatleri', 'izinli ya da raporlu', 'metre cinsinden uzaklık', 'çerez', 'koordinatları saklanmaz', 'biyometrik'],
    en: ['staff number', 'phone number', 'arrival and departure', 'day off or sick leave', 'in metres', 'cookie', 'coordinates are not stored', 'biometric'],
  };
  for (const locale of ['tr', 'en'] as const) {
    const line = scope[locale].exec(getLegalTemplateDefault('veri-isleyici-sozlesmesi', locale).content)?.[1] ?? '';
    for (const words of data[locale]) assert.ok(line.includes(words), `${locale}: ${words}`);
  }
});
