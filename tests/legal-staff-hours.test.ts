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
const MIGRATIONS = ['20261223100000_dpa_staff_hours', '20261228090000_staff_panel_notice'].map((name) => readFileSync(`prisma/migrations/${name}/migration.sql`, 'utf8'));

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

const read = (sql: string): Change[] =>
  sql.split(/;\n/).flatMap((statement) => {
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

const steps = MIGRATIONS.map(read);

/** What a later migration made of a sentence an earlier one had written. */
const today = (change: Change, step: number): string =>
  steps
    .slice(step + 1)
    .flat()
    .filter((later) => later.key === change.key && later.column === change.column)
    .reduce((text, later) => text.replace(later.before, () => later.after), change.after);

test('every statement of the migrations was read', () => {
  assert.deepEqual(steps.map((changes) => changes.length), MIGRATIONS.map((sql) => sql.match(/^UPDATE /gm)?.length));
  assert.ok(steps.every((changes) => changes.length > 20));
});

test('templates and migrations carry the same sentences', () => {
  steps.forEach((changes, step) => {
    for (const change of changes) {
      const { key, column, before } = change;
      // The terms were reworded with the 2026-12-24 plans (tests/plan-catalog-migration.test.ts checks them).
      if (key === 'kullanim-sozlesmesi') continue;
      const after = today(change, step);
      const texts = (['tr', 'en'] as const).map((locale) => getLegalTemplateDefault(key, locale)[column]);
      assert.equal(texts.filter((text) => text.includes(after)).length, 1, `${key}: ${after.slice(0, 80)}`);
      if (!after.includes(before)) assert.ok(!texts.some((text) => text.includes(before)), `${key} still says: ${before}`);
    }
  });
});

test('a copy that already has the new text is left alone', () => {
  steps.forEach((changes, step) => {
    for (const { before, after, guarded } of changes) {
      assert.ok(MIGRATIONS[step].includes(`position('${sqlQuote(before)}' in`), before);
      if (after.includes(before)) assert.ok(guarded, `no guard for: ${before}`);
    }
  });
});

test('staff read what their panel keeps, in both languages', () => {
  const notice = {
    tr: ['e-posta adresiniz', 'Personel paneli (kullanıyorsanız)', 'geri çevrilemeyen özeti', 'girişi açık telefonların', 'saat düzeltme istekleriniz', 'paneliniz kapanır'],
    en: ['the e-mail address', 'Staff panel (if you use it)', 'irreversible hash of your password', 'phone that is signed in', 'your requests for time off', 'Your panel closes'],
  };
  for (const locale of ['tr', 'en'] as const) {
    const { content } = getLegalTemplateDefault('mesai-aydinlatma', locale);
    for (const words of notice[locale]) assert.ok(content.includes(words), `${locale}: ${words}`);
    assert.ok(getLegalTemplateDefault('cerez-politikasi', locale).content.includes("'buaze_staff', 'buaze_staff_lang'"), locale);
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
