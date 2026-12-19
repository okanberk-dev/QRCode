// Menu designs: the catalogue, the stored-value reader / normaliser and the
// resolver (src/lib/menu-design.ts), and the "Mavi" design's colour roles
// (src/lib/menu-designs/mavi.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { contrastRatio } from '../src/lib/qr-colors';
import {
  DEFAULT_MENU_DESIGN, MENU_DESIGNS, MENU_DESIGN_IDS, MENU_DESIGN_ORDER, MENU_FONT_STACKS, STYLE_VALUE_RE,
  countOverrides, defaultOptions, designIdOf, designKey, normalizeMenuDesign, readMenuDesign, resolveMenuDesign,
  sanitizeTagline,
} from '../src/lib/menu-design';
import { MAVI_DEFAULT_ACCENT, MAVI_PAPERS, maviFill } from '../src/lib/menu-designs/mavi';

const HEX = /^#[0-9A-F]{6}$/;

test('catalogue: every id has a definition, a gallery place and sane options', () => {
  assert.deepEqual([...MENU_DESIGN_ORDER].sort(), [...MENU_DESIGN_IDS].sort());
  assert.ok(MENU_DESIGN_IDS.includes(DEFAULT_MENU_DESIGN));
  for (const id of MENU_DESIGN_IDS) {
    const def = MENU_DESIGNS[id];
    assert.equal(def.id, id);
    assert.match(def.defaultAccent, HEX);
    assert.ok(def.label.tr && def.label.en && def.vibe.tr && def.vibe.en && def.summary.tr && def.summary.en);
    const keys = new Set<string>();
    for (const opt of def.options) {
      assert.ok(!keys.has(opt.key), `${id}.${opt.key} is unique`);
      keys.add(opt.key);
      assert.ok(opt.values.length >= 2, `${id}.${opt.key} offers a choice`);
      assert.ok(opt.values.some((v) => v.id === opt.default), `${id}.${opt.key} default is a value`);
      assert.equal(new Set(opt.values.map((v) => v.id)).size, opt.values.length);
      for (const v of opt.values) assert.ok(v.label.tr && v.label.en);
    }
  }
});

test('readMenuDesign: v2 kept, unknown options and keys dropped, never throws', () => {
  assert.deepEqual(readMenuDesign({ v: 2, design: 'mavi', options: { paper: 'cream', bogus: 'x', items: 'grid' }, extra: 1 }), {
    v: 2, design: 'mavi', options: { paper: 'cream' },
  });
  assert.deepEqual(readMenuDesign({ v: 2, design: 'mavi', tagline: ' Taze\n' }), { v: 2, design: 'mavi', tagline: 'Taze' });
  for (const bad of [null, undefined, 1, 'x', [], { v: 3, design: 'mavi' }, { v: 2, design: 'classic' }, { v: 2 }]) {
    assert.equal(readMenuDesign(bad), null, JSON.stringify(bad));
  }
  const throwing = { get v() { throw new Error('boom'); } };
  assert.equal(readMenuDesign(throwing), null);
});

test('readMenuDesign: a retired v1 preset row renders the default design, keeping its tagline', () => {
  assert.equal(readMenuDesign({ v: 1, preset: 'sokak', density: 'airy' }), null);
  assert.deepEqual(readMenuDesign({ v: 1, preset: 'noir', tagline: '1987’den beri' }), {
    v: 2, design: DEFAULT_MENU_DESIGN, tagline: '1987’den beri',
  });
});

test('normalizeMenuDesign: defaults dropped, canonical order, default design alone is null', () => {
  assert.equal(normalizeMenuDesign(null), null);
  assert.equal(normalizeMenuDesign({ v: 2, design: 'mavi' }), null);
  assert.equal(normalizeMenuDesign({ v: 2, design: 'mavi', options: { paper: 'paper', items: 'auto' } }), null);
  const n = normalizeMenuDesign({ v: 2, design: 'mavi', options: { case: 'asis', paper: 'cream', photos: 'mono', x: 'y' } });
  assert.deepEqual(n, { v: 2, design: 'mavi', options: { paper: 'cream', case: 'asis' } });
  assert.deepEqual(Object.keys(n?.options ?? {}), ['paper', 'case']);
  assert.equal(countOverrides(n), 2);
  assert.equal(designKey({ v: 2, design: 'mavi', options: { case: 'asis', paper: 'cream' } }), designKey(n));
  assert.equal(designIdOf(null), DEFAULT_MENU_DESIGN);
});

test('sanitizeTagline keeps joined emoji and ZWNJ, strips bidi controls, caps length', () => {
  assert.equal(sanitizeTagline('Şef 🧑‍🍳 önerir'), 'Şef 🧑‍🍳 önerir');
  assert.equal(sanitizeTagline('a\u202Eb'), 'a b');
  assert.equal(sanitizeTagline('x'.repeat(81)), null);
  assert.equal(sanitizeTagline('   '), null);
});

test('resolveMenuDesign: defaults, owner options, logo-only options fall back without a logo', () => {
  const plain = resolveMenuDesign({ menuAccentColor: null, menuDesign: null });
  assert.equal(plain.designId, 'mavi');
  assert.deepEqual(plain.options, defaultOptions('mavi'));
  assert.equal(plain.accent, MAVI_DEFAULT_ACCENT);
  assert.equal(plain.themeColor, MAVI_DEFAULT_ACCENT);

  const withLogoChoice = { v: 2, design: 'mavi', options: { brand: 'logo' } };
  assert.equal(resolveMenuDesign({ menuAccentColor: null, menuDesign: withLogoChoice }).options.brand, 'name');
  assert.equal(resolveMenuDesign({ menuAccentColor: null, menuDesign: withLogoChoice, hasLogo: true }).options.brand, 'logo');

  const cream = resolveMenuDesign({ menuAccentColor: '#abc', menuDesign: { v: 2, design: 'mavi', options: { paper: 'cream', case: 'asis' } } });
  assert.equal(cream.accent, '#AABBCC');
  assert.equal(cream.style['--m-bg'], MAVI_PAPERS.cream);
  assert.equal(cream.style['--m-case'], 'none');
});

test('resolveMenuDesign: the scope style is a closed, safe set of values', () => {
  const cases = [
    { menuAccentColor: null, menuDesign: null },
    { menuAccentColor: '#C6F24E', menuDesign: { v: 2, design: 'mavi', options: { wordmark: 'sans', paper: 'white' } } },
    { menuAccentColor: '#0A0A0A', menuDesign: { v: 2, design: 'mavi', options: { wordmark: 'serif' } } },
  ];
  for (const input of cases) {
    const d = resolveMenuDesign(input);
    for (const [key, value] of Object.entries(d.style)) {
      if (key === 'colorScheme') continue;
      assert.match(key, /^--(m-[a-z0-9-]+|font-heading|font-menu-heading)$/, key);
      assert.ok(STYLE_VALUE_RE.test(String(value)) || MENU_FONT_STACKS.includes(String(value)), `${key}: ${value}`);
    }
    assert.equal(d.style['--font-heading'], 'var(--font-menu-heading)');
    // Deterministic.
    assert.deepEqual(resolveMenuDesign(input), d);
  }
});

test('Mavi: every owner colour stays readable on every paper (text, on-fill, muted)', () => {
  const steps = [0, 0x33, 0x66, 0x99, 0xcc, 0xff];
  const h = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  let checked = 0;
  for (const r of steps) for (const g of steps) for (const b of steps) {
    const accent = `#${h(r)}${h(g)}${h(b)}`;
    for (const paper of Object.keys(MAVI_PAPERS)) {
      const d = resolveMenuDesign({ menuAccentColor: accent, menuDesign: { v: 2, design: 'mavi', options: { paper } } });
      const s = d.style;
      const bg = s['--m-bg'] as string;
      assert.ok(contrastRatio(s['--m-ink'] as string, bg) >= 4.5, `ink ${accent} on ${paper}`);
      assert.ok(contrastRatio(s['--m-muted'] as string, bg) >= 4.5, `muted ${accent} on ${paper}`);
      assert.ok(contrastRatio(s['--m-pale'] as string, bg) >= 3, `pale ${accent} on ${paper}`);
      assert.ok(contrastRatio(s['--m-on-fill'] as string, s['--m-fill'] as string) >= 4.5, `on-fill ${accent} on ${paper}`);
      assert.ok(contrastRatio(s['--m-on-fill-muted'] as string, s['--m-fill'] as string) >= 4.5, `on-fill-muted ${accent}`);
      checked += 1;
    }
  }
  assert.equal(checked, 216 * 3);
});

test('Mavi: the default blue keeps its exact colour with paper text', () => {
  const f = maviFill(MAVI_DEFAULT_ACCENT, MAVI_PAPERS.paper);
  assert.deepEqual(f, { fill: MAVI_DEFAULT_ACCENT, onFill: MAVI_PAPERS.paper, adjusted: false });
  const d = resolveMenuDesign({ menuAccentColor: null, menuDesign: null });
  assert.equal(d.accentAdjusted, false);
  assert.equal(d.style['--m-ink'], MAVI_DEFAULT_ACCENT);
  // A light colour gets dark ink on the untouched fill.
  const lime = maviFill('#C6F24E', MAVI_PAPERS.paper);
  assert.equal(lime.fill, '#C6F24E');
  assert.notEqual(lime.onFill, MAVI_PAPERS.paper);
});
