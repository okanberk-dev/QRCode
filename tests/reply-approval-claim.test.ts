import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getLegalTemplateDefault } from '../src/lib/legal/templates';

/**
 * The site may not promise that no reply ever goes out without the owner:
 * Google auto-reply (CLAUDE.md §54) sends on its own once the owner turns it
 * on. What holds is narrower — a feedback draft goes nowhere until the owner
 * sends it (§51).
 */
const ABSOLUTE = [
  /onay(lamadan|ınız olmadan)\s+hiçbir (yanıt|şey)[^.]*gönderilmez/i,
  /hiçbir yanıt siz (onaylamadan|göndermeden)/i,
  /no reply (is sent|goes out)[^.]*(your approval|you approve|unless you)/i,
  /nothing (is sent|goes out)[^.]*(your approval|you approve)/i,
  /always reviewed and approved/i,
];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'dashboard' ? [] : files(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const SOURCES = [
  ...files('src/app/[locale]'),
  ...files('src/components/marketing'),
  ...files('src/components/product-scenes'),
  ...files('src/lib/seo'),
  ...files('src/lib/roi'),
  'src/lib/help-articles.ts',
  'src/lib/module-addon-copy.ts',
  'src/lib/module-overview.ts',
  'src/components/dashboard/settings/sections/BusinessPulseAiSettings.tsx',
];

test('no page promises that a reply never goes out on its own', () => {
  const hits = SOURCES.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, i) => (ABSOLUTE.some((re) => re.test(line)) ? [`${file}:${i + 1}`] : [])),
  );
  assert.deepEqual(hits, []);
});

test('the Pulse AI page, the questions and the policy page name Google auto-reply in both languages', () => {
  for (const file of [
    'src/app/[locale]/features/pulse-ai/page.tsx',
    'src/app/[locale]/faq/_content.ts',
    'src/app/[locale]/google-compliance/page.tsx',
    'src/components/marketing/home/HomePulseAi.tsx',
  ]) {
    const text = readFileSync(file, 'utf8');
    assert.match(text, /otomatik yanıt/i, file);
    assert.match(text, /automatic replies/i, file);
  }
});

test('the privacy policy and the migration name the exception with the same sentence', () => {
  const sql = readFileSync('prisma/migrations/20261228120000_reply_approval_wording/migration.sql', 'utf8');
  const changes = [...sql.matchAll(/UPDATE "legal_documents"\nSET "content" = replace\("content",\n {2}'(.+)',\n {2}'(.+)'\)/g)].map((m) => [
    m[1].replace(/''/g, "'"),
    m[2].replace(/''/g, "'"),
  ]);
  assert.equal(changes.length, 2);
  (['tr', 'en'] as const).forEach((locale, i) => {
    const { content } = getLegalTemplateDefault('gizlilik-politikasi', locale);
    assert.ok(content.includes(changes[i][1]), locale);
    assert.ok(!content.includes(changes[i][0]), locale);
  });
});
