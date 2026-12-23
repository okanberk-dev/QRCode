import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import React, { createElement, Fragment } from 'react';
import { renderLegalContent } from '../src/lib/legal/render';
import { subprocessorTable } from '../src/lib/legal/subprocessors';
import { getLegalTemplateDefault } from '../src/lib/legal/templates';
import { LEGAL_DOCUMENT_KEYS } from '../src/lib/legal/keys';

// tsx compiles JSX to React.createElement.
(globalThis as { React?: typeof React }).React = React;

const html = (content: string) => renderToStaticMarkup(createElement(Fragment, null, ...renderLegalContent(content, 'tr')));

test('a markdown table in a legal text becomes a table', () => {
  const out = html('Önce.\n| Amaç | **Sebep** |\n|---|---|\n| Bir | [Gizlilik](/gizlilik) |\n| İki | Üç |\n\nSonra.');
  assert.match(out, /<p>Önce\.<\/p><div class="legal-table"><table>/);
  assert.match(out, /<th scope="col">Amaç<\/th><th scope="col"><strong>Sebep<\/strong><\/th>/);
  assert.equal(out.match(/<td>/g)?.length, 4);
  assert.match(out, /<td><a href="\/tr\/gizlilik">Gizlilik<\/a><\/td>/);
  assert.match(out, /<\/table><\/div><p>Sonra\.<\/p>/);
});

test('no legal text shows the source of a table', () => {
  for (const key of LEGAL_DOCUMENT_KEYS) {
    for (const locale of ['tr', 'en'] as const) {
      const content = getLegalTemplateDefault(key, locale).content;
      assert.doesNotMatch(html(content.replaceAll('{{SUBPROCESSOR_TABLE}}', subprocessorTable(locale))), /\|\s*-{3}/, `${key} ${locale}`);
    }
  }
});
