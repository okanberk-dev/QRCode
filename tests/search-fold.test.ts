import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldForSearch, foldQuery, foldedIncludes } from '../src/lib/search-fold';

test('Turkish letters and case do not change the result', () => {
  const comment = 'Çok BEKLEDİM ama kahve güzeldi, ılık çorba geldi. Işık loştu, ağır şef.';
  for (const q of [
    'güzel', 'guzel', 'GÜZEL', 'GUZEL',
    'BEKLEDİM', 'BEKLEDIM', 'bekledim', 'bekledım',
    'ılık', 'ilik', 'ILIK', 'İLİK',
    'çorba', 'corba', 'ÇORBA',
    'ışık', 'isik', 'IŞIK',
    'loştu', 'lostu', 'ağır', 'agir', 'AĞIR', 'şef', 'SEF',
  ]) {
    assert.equal(foldedIncludes([comment], q), true, q);
  }
  assert.equal(foldedIncludes([comment], 'soğuk'), false);
});

test('both ways of writing an accent fold to the same letters', () => {
  assert.equal(foldForSearch('Cafe\u0301 Gu\u0308zel'), 'cafe guzel');
  assert.equal(foldForSearch('Café Güzel'), 'cafe guzel');
  assert.equal(foldForSearch('ıİIi'), 'iiii');
});

test('any field may match, an empty query matches all, spaces are evened out', () => {
  assert.equal(foldedIncludes([null, 'Işıl Çağ'], 'isil  cag'), true);
  assert.equal(foldedIncludes([null, undefined], 'a'), false);
  assert.equal(foldedIncludes([null], '   '), true);
  assert.equal(foldQuery('  Çok   GÜZEL '), 'cok guzel');
});
