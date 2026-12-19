// Write-side validation of the menu design (server only).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { AccentWrite, CoverWrite, MENU_COVER_MAX_CHARS, MenuDesignWriteSchema } from '../src/lib/menu-design-schema';

test('MenuDesignWriteSchema: strict v2, enumerated options, sanitised tagline', () => {
  assert.deepEqual(
    MenuDesignWriteSchema.parse({ v: 2, design: 'mavi', options: { paper: 'cream', items: 'cards' }, tagline: ' Ev\nyapımı ' }),
    { v: 2, design: 'mavi', options: { paper: 'cream', items: 'cards' }, tagline: 'Ev yapımı' },
  );
  for (const bad of [
    { v: 2, design: 'mavi', css: 'color:red' },
    { v: 1, preset: 'classic' },
    { v: 2, design: 'classic' },
    { v: 2, design: 'mavi', options: { paper: '#FF0000' } },
    { v: 2, design: 'mavi', options: { typeface: 'clash' } },
    { v: 2, design: 'mavi', options: { paper: 'x'.repeat(41) } },
    { v: 2, design: 'mavi', options: ['paper'] },
    { v: 2, design: 'mavi', tagline: '' },
    { v: 2, design: 'mavi', tagline: ' \n\u200B ' },
    { v: 2, design: 'mavi', tagline: 'x'.repeat(81) },
    { v: 2, design: 'mavi', tagline: 'x'.repeat(401) },
    null,
  ]) {
    assert.equal(MenuDesignWriteSchema.safeParse(bad).success, false, JSON.stringify(bad));
  }
  // HTML-looking text is plain text, stored as such (rendered escaped).
  assert.equal(MenuDesignWriteSchema.parse({ v: 2, design: 'mavi', tagline: '<b>x</b>' }).tagline, '<b>x</b>');
});

test('AccentWrite: #RGB → #RRGGBB, rejects non-hex', () => {
  assert.equal(AccentWrite.parse('#abc'), '#AABBCC');
  assert.equal(AccentWrite.parse(' #c6f24e '), '#C6F24E');
  for (const bad of ['rgb(0,0,0)', 'red', '#12345', '#1234567', '', 'url(x)']) {
    assert.equal(AccentWrite.safeParse(bad).success, false, bad);
  }
});

test('CoverWrite: raster data URLs only; "" → null', () => {
  assert.equal(CoverWrite.parse(null), null);
  assert.equal(CoverWrite.parse(''), null);
  const ok = 'data:image/webp;base64,AAAA';
  assert.equal(CoverWrite.parse(ok), ok);
  for (const bad of [
    'data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/gif;base64,AAAA',
    'https://example.com/cover.jpg',
    'data:image/webp;base64,' + 'A'.repeat(MENU_COVER_MAX_CHARS),
  ]) {
    assert.equal(CoverWrite.safeParse(bad).success, false, bad.slice(0, 40));
  }
});
