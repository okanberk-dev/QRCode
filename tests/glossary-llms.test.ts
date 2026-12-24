import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLOSSARY, GLOSSARY_TERM_COUNT, glossaryLinkPath } from '../src/lib/glossary';
import { FEATURE_CATALOG } from '../src/app/[locale]/features/_components/feature-catalog';
import { getStaticHelpArticle } from '../src/lib/help-articles';
import { buildLlmsFull, type LlmsFullInput } from '../src/lib/seo/llms-full';
import { BUAZE_LIMITS, buildLlmsTxt, catalogLlmsPrices } from '../src/lib/seo/llms-txt';
import { HOME_FAQ } from '../src/components/marketing/home/home-faq';
import { buildFaqGroups } from '../src/app/[locale]/faq/_content';

const ROUTES = new Set(JSON.parse(fs.readFileSync('src/lib/seo/public-routes.generated.json', 'utf8')) as string[]);
const LOCALES = ['tr', 'en'] as const;

function pageExists(path: string, locale: 'tr' | 'en'): boolean {
  const help = path.match(/^\/help\/([a-z0-9-]+)$/);
  if (help) return Boolean(getStaticHelpArticle(locale, help[1]));
  return ROUTES.has(path.replace(/^\//, ''));
}

test('glossary terms are unique, complete in both languages and link to real pages', () => {
  const ids = GLOSSARY.flatMap((group) => group.terms.map((term) => term.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, GLOSSARY_TERM_COUNT);
  for (const group of GLOSSARY) {
    for (const term of group.terms) {
      for (const locale of LOCALES) {
        const words = term[locale].definition.split(/\s+/).length;
        // Short enough to quote, long enough to stand on its own.
        assert.ok(words >= 18 && words <= 75, `${term.id}/${locale}: ${words} words`);
        assert.match(term[locale].definition, /[.!?]$/, `${term.id}/${locale} ends without a full stop`);
        if (term.link) {
          const path = glossaryLinkPath(term.link, locale);
          assert.ok(pageExists(path, locale), `${term.id}/${locale} links to ${path}`);
        }
      }
    }
  }
});

function input(locale: 'tr' | 'en'): LlmsFullInput {
  return {
    locale,
    prices: catalogLlmsPrices(),
    sectors: [{ slug: 'restaurants', name: 'Restoranlar', where: 'Masa kartı' }],
    help: [{ slug: 'quick-start', category: 'getting-started', title: 'Rehber', markdown: 'Metin.' }],
    posts: [{ slug: 'yazi', title: 'Yazı', description: 'Özet.', published: '2026-11-30' }],
  };
}

test('the full text carries every feature, term and question once', () => {
  for (const locale of LOCALES) {
    const text = buildLlmsFull(input(locale));
    assert.doesNotMatch(text, /undefined|\[object|NaN/);
    for (const feature of FEATURE_CATALOG) {
      assert.ok(text.includes(feature.summary[locale]), `${locale}: ${feature.id}`);
      assert.ok(pageExists(feature.path, locale), feature.path);
    }
    for (const term of GLOSSARY.flatMap((group) => group.terms)) assert.ok(text.includes(term[locale].definition));
    for (const limit of BUAZE_LIMITS[locale]) assert.ok(text.includes(limit));
    const questions = [...HOME_FAQ[locale], ...buildFaqGroups(locale).flatMap((group) => group.items)];
    for (const { q } of questions) assert.equal(text.split(`\n### ${q}\n`).length, 2, `${locale}: ${q}`);
    assert.ok(text.includes('/blog/yazi.md'));
    assert.ok(text.includes(`https://www.buaze.com/${locale}/help/quick-start`));
  }
});

test('Turkish prices come from the same numbers as the English ones', () => {
  const tr = buildLlmsFull(input('tr'));
  const en = buildLlmsFull(input('en'));
  const priced = catalogLlmsPrices().plans.filter((p) => !p.contactSales);
  assert.ok(priced.length > 0);
  for (const amount of priced.flatMap((p) => [p.monthlyTry, p.extraTry ?? 0])) {
    assert.ok(tr.includes(`${amount.toLocaleString('tr-TR')} TL`), String(amount));
    assert.ok(en.includes(`${amount.toLocaleString('en-US')} TL`), String(amount));
  }
});

test('llms.txt points to the full text, the glossary and the Markdown copies', () => {
  const text = buildLlmsTxt(catalogLlmsPrices());
  for (const needle of ['https://www.buaze.com/llms-full.txt', 'https://www.buaze.com/tr/llms-full.txt', '/tr/glossary', '.md']) {
    assert.ok(text.includes(needle), needle);
  }
  assert.doesNotMatch(text, /\$\{|\{\{/);
});
