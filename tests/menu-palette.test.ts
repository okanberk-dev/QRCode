// Colour maths shared by every menu design (src/lib/menu-palette.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { contrastRatio } from '../src/lib/qr-colors';
import { BLACK, ON_DARK, WHITE, contrast, ensureAll, mixHex, readableOn } from '../src/lib/menu-palette';

test('mixHex: endpoints, rounding, uppercase', () => {
  assert.equal(mixHex('#000000', '#ffffff', 0), '#000000');
  assert.equal(mixHex('#000000', '#ffffff', 1), '#FFFFFF');
  assert.equal(mixHex('#000000', '#FFFFFF', 0.5), '#808080'); // 127.5 rounds up
  assert.equal(mixHex('#abc', '#AABBCC', 0.3), '#AABBCC');
});

test('ensureAll: unchanged when it already passes, total otherwise', () => {
  assert.deepEqual(ensureAll('#000000', ['#FFFFFF'], 4.5, BLACK), { color: '#000000', adjusted: false });
  const r = ensureAll('#FFFFFF', ['#FFFFFF'], 4.5, BLACK);
  assert.equal(r.adjusted, true);
  assert.ok(contrastRatio(r.color, '#FFFFFF') >= 4.5);
  // Impossible floor: still returns the extreme instead of throwing.
  assert.equal(ensureAll('#777777', ['#808080'], 30, BLACK).color, '#000000');
});

test('readableOn picks the stronger of ink and white; contrast is symmetric', () => {
  assert.equal(readableOn('#FFFFFF'), ON_DARK);
  assert.equal(readableOn('#000000'), WHITE);
  assert.equal(readableOn('#003FE1'), WHITE);
  assert.equal(contrast('#003FE1', '#FAFAFA'), contrast('#FAFAFA', '#003FE1'));
});
