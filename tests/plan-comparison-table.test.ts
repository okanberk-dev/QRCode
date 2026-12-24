import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PlanComparisonTable from '../src/components/marketing/PlanComparisonTable';
import type { PublicPlan } from '../src/lib/subscription-plans';
import { salePlans } from './fixtures/sale-plans';

// tsx compiles the components' JSX with the classic runtime (tsconfig keeps JSX for Next).
(globalThis as { React?: typeof React }).React = React;

const render = (locale: 'tr' | 'en', plans: PublicPlan[] = salePlans(locale)) =>
  renderToStaticMarkup(createElement(PlanComparisonTable, { locale, plans }));

/** Yes / no cells of one row, in column order. */
function rowCells(html: string, label: string): string[] {
  const start = html.indexOf(label);
  assert.ok(start > -1, `row "${label}" missing`);
  const row = html.slice(start, html.indexOf('</tr>', start));
  return [...row.matchAll(/<span class="sr-only">([^<]+)<\/span>/g)].map((m) => m[1]);
}

test('comparison table: Standart, Premium, Franchise and, last, no payment', () => {
  const html = render('tr');
  const head = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
  const names = ['Standart', 'Premium', 'Franchise', 'Ödeme yapmazsanız'];
  const at = names.map((n) => head.indexOf(`>${n}<`));
  assert.ok(at.every((n) => n > -1), 'a column is missing');
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'column order');
  assert.match(html, /₺600\/ay/);
  assert.match(html, /₺900\/ay/);
  assert.equal((html.match(/₺500\/ay/g) ?? []).length, 2, 'the extra business price of both plans');
  assert.match(html, /Size özel fiyat<a [^>]*href="\/tr\/contact\?konu=franchise">Görüşme planlayın</);
  assert.match(html, />Sınırsız</);
  assert.doesNotMatch(html, /₺0|Genel/);
});

test('comparison table: feature rows follow moduleKeys; free use has no module', () => {
  const html = render('tr');
  assert.deepEqual(rowCells(html, 'Mesai takibi: kapıdaki QR kodla'), ['Var', 'Var', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Dijital QR menü'), ['Var', 'Var', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Google dışındaki 9 yorum platformu'), ['Var', 'Var', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Dijital sadakat kartı'), ['Yok', 'Var', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Pulse AI yanıt taslakları'), ['Yok', 'Var', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Google yorumlarına panelden yanıt (Google erişimi açıldığında)'), ['Yok', 'Yok', 'Var', 'Yok']);
  assert.deepEqual(rowCells(html, 'Değerlendirme QR kodları'), ['Var', 'Var', 'Var', 'Var']);
  assert.deepEqual(rowCells(html, 'Analitik raporlar, müşteri listesi'), ['Var', 'Var', 'Var', 'Var']);
});

test('comparison table: the English page shows dollars', () => {
  const html = render('en');
  assert.match(html, /\$12\/mo/);
  assert.match(html, /\$18\/mo/);
  assert.match(html, /\$10\/mo/);
  assert.match(html, />If you do not pay</);
  assert.doesNotMatch(html, /₺|TRY/);
});

test('comparison table: hidden when a plan does not manage modules', () => {
  const [standard, ...rest] = salePlans('tr');
  assert.equal(render('tr', [{ ...standard, modulesManaged: false, moduleKeys: [] }, ...rest]), '');
  assert.equal(render('tr', []), '');
});
