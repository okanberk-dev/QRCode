// Menu Studio "Görünüm": overlapping saves (ThemeSync), the local draft
// diff, and design / option / tagline edits (menu-theme.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCENT_SWATCHES,
  THEME_KEYS,
  beginThemeSave,
  createThemeSync,
  draftDesignId,
  findSwatch,
  isThemeDirty,
  rebaseThemeDraft,
  settleThemeSave,
  themeDiff,
  withDesign,
  withDesignRestored,
  withOption,
  withoutOptions,
  withTagline,
  type ThemeValues,
} from '../src/app/[locale]/dashboard/restaurants/[id]/menu/_components/menu-theme';
import type { MenuDesign } from '../src/lib/menu-design';

const start: ThemeValues = { menuAccentColor: null, menuLogoUrl: null, menuDesign: null, menuCoverUrl: null };
const CREAM: MenuDesign = { v: 2, design: 'mavi', options: { paper: 'cream' } };

test('ACCENT_SWATCHES: twelve distinct, valid, named colours', () => {
  assert.equal(ACCENT_SWATCHES.length, 12);
  assert.equal(new Set(ACCENT_SWATCHES.map((s) => s.hex)).size, 12);
  for (const s of ACCENT_SWATCHES) {
    assert.match(s.hex, /^#[0-9A-F]{6}$/);
    assert.ok(s.tr && s.en);
    assert.doesNotMatch(s.tr, /^#/);
  }
});

test('findSwatch: matches ignoring case, custom colours are not swatches', () => {
  assert.equal(findSwatch('#c6f24e')?.tr, 'Limon');
  assert.equal(findSwatch('#3F3F46'), null, 'a saved colour outside the list is a custom colour');
  assert.equal(findSwatch(null), null);
});

test('one save that succeeds: the screen shows the saved value', () => {
  let s = createThemeSync(start);
  const a = beginThemeSave(s);
  s = a.state;
  const done = settleThemeSave(s, a.seq, { menuAccentColor: '#112233' }, true);
  assert.equal(done.state.inFlight, 0);
  assert.equal(done.ui?.menuAccentColor, '#112233');
});

test('a slow old answer never writes an old colour back', () => {
  let s = createThemeSync(start);
  const first = beginThemeSave(s); s = first.state;
  const second = beginThemeSave(s); s = second.state;
  // The newer request answers first.
  const r2 = settleThemeSave(s, second.seq, { menuAccentColor: '#222222' }, true); s = r2.state;
  assert.equal(r2.ui, null, 'the first request is still running — no sync yet');
  // Then the older one arrives.
  const r1 = settleThemeSave(s, first.seq, { menuAccentColor: '#111111' }, true); s = r1.state;
  assert.equal(r1.ui?.menuAccentColor, '#222222');
});

test('a failed save is taken back once nothing else is running', () => {
  let s = createThemeSync({ ...start, menuAccentColor: '#AAAAAA' });
  const a = beginThemeSave(s); s = a.state;
  const failed = settleThemeSave(s, a.seq, { menuAccentColor: '#BBBBBB' }, false);
  assert.equal(failed.ui?.menuAccentColor, '#AAAAAA');
});

test('different fields do not interfere: an older design save still counts when the newer accent save answers first', () => {
  let s = createThemeSync(start);
  const theme = beginThemeSave(s); s = theme.state;
  const accent = beginThemeSave(s); s = accent.state;
  s = settleThemeSave(s, accent.seq, { menuAccentColor: '#222222' }, true).state;
  const last = settleThemeSave(s, theme.seq, { menuDesign: CREAM }, true);
  assert.deepEqual(last.ui?.menuDesign, CREAM);
  assert.equal(last.ui?.menuAccentColor, '#222222');
});

test('an older failure while a newer save succeeded: the failed field is reverted, the new one kept', () => {
  let s = createThemeSync(start);
  const theme = beginThemeSave(s); s = theme.state;
  const accent = beginThemeSave(s); s = accent.state;
  s = settleThemeSave(s, theme.seq, { menuDesign: CREAM }, false).state;
  const last = settleThemeSave(s, accent.seq, { menuAccentColor: '#222222' }, true);
  assert.equal(last.ui?.menuDesign, null);
  assert.equal(last.ui?.menuAccentColor, '#222222');
});

// ── Local design draft ───────────────────────────────────────────────────

test('themeDiff: no change → {}', () => {
  assert.deepEqual(themeDiff(start, { ...start }), {});
  const saved: ThemeValues = { ...start, menuDesign: CREAM, menuAccentColor: '#C6F24E', menuLogoUrl: 'data:image/png;base64,AAA' };
  assert.deepEqual(themeDiff(saved, { ...saved }), {});
});

test('themeDiff: only the changed keys', () => {
  assert.deepEqual(themeDiff(start, { ...start, menuAccentColor: '#0E7C66', menuLogoUrl: null }), { menuAccentColor: '#0E7C66' });
  assert.deepEqual(themeDiff(start, withOption(start, 'items', 'cards')), {
    menuDesign: { v: 2, design: 'mavi', options: { items: 'cards' } },
  });
});

test('themeDiff: accent compared after normaliseHex (case, shorthand) and sent normalised', () => {
  const saved: ThemeValues = { ...start, menuAccentColor: '#AABBCC' };
  assert.deepEqual(themeDiff(saved, { ...saved, menuAccentColor: '#abc' }), {});
  assert.deepEqual(themeDiff(start, { ...start, menuAccentColor: '#c6f24e' }), { menuAccentColor: '#C6F24E' });
  assert.deepEqual(themeDiff(saved, { ...saved, menuAccentColor: null }), { menuAccentColor: null });
});

test('themeDiff: logo and cover by string; removal → null', () => {
  const saved: ThemeValues = { ...start, menuLogoUrl: 'L1', menuCoverUrl: 'C1' };
  assert.deepEqual(themeDiff(saved, { ...saved, menuLogoUrl: 'L2' }), { menuLogoUrl: 'L2' });
  assert.deepEqual(themeDiff(saved, { ...saved, menuLogoUrl: '', menuCoverUrl: null }), { menuLogoUrl: null, menuCoverUrl: null });
});

test('isThemeDirty follows themeDiff', () => {
  assert.equal(isThemeDirty(start, withOption(start, 'paper', 'white')), true);
  assert.equal(isThemeDirty(start, withOption(start, 'paper', 'paper')), false, 'the default is not a change');
});

test('confirmedSeq covers every THEME_KEY (a missing key would never confirm)', () => {
  assert.deepEqual(Object.keys(createThemeSync(start).confirmedSeq).sort(), [...THEME_KEYS].sort());
});

test('themeDiff: equivalent designs with a different key order → no diff', () => {
  const a: MenuDesign = { v: 2, design: 'mavi', options: { paper: 'cream', case: 'asis' }, tagline: 'Odun ateşinde' };
  const b = JSON.parse('{"tagline":"Odun ateşinde","options":{"case":"asis","paper":"cream"},"design":"mavi","v":2}') as MenuDesign;
  assert.deepEqual(themeDiff({ ...start, menuDesign: a }, { ...start, menuDesign: b }), {});
});

test('withOption: defaults delete the override; the last option back to default → null design', () => {
  const one = withOption(start, 'photos', 'natural');
  assert.deepEqual(one.menuDesign, { v: 2, design: 'mavi', options: { photos: 'natural' } });
  assert.equal(withOption(one, 'photos', 'mono').menuDesign, null);
  const two = withOption(one, 'paper', 'white');
  assert.deepEqual(Object.keys(two.menuDesign?.options ?? {}), ['paper', 'photos'], 'canonical option order');
});

test('withDesign: the current design is a no-op; withDesignRestored keeps the tagline typed after it', () => {
  assert.equal(draftDesignId(start), 'mavi');
  const same = withDesign(start, 'mavi');
  assert.equal(same.values, start);
  assert.equal(same.dropped, false);
  const custom = withTagline(withOption(start, 'items', 'list'), 'Eski slogan');
  const restored = withDesignRestored(withTagline(start, 'Yeni slogan'), { menuDesign: custom.menuDesign });
  assert.equal(restored.menuDesign?.options?.items, 'list');
  assert.equal(restored.menuDesign?.tagline, 'Yeni slogan');
});

test('withoutOptions + withTagline: reset keeps content; empty tagline removes the key', () => {
  const custom = withTagline(withOption(withOption(start, 'items', 'list'), 'case', 'asis'), '  1987’den beri  ');
  assert.deepEqual(withoutOptions(custom).menuDesign, { v: 2, design: 'mavi', tagline: '1987’den beri' });
  assert.equal(withTagline(custom, '   ').menuDesign?.tagline, undefined);
  assert.equal(withTagline(start, '   ').menuDesign, null);
});

test('settleThemeSave confirms menuDesign; an out-of-order old answer never overwrites it', () => {
  let s = createThemeSync(start);
  const first = beginThemeSave(s); s = first.state;
  const second = beginThemeSave(s); s = second.state;
  const newer: MenuDesign = { v: 2, design: 'mavi', options: { paper: 'white' } };
  s = settleThemeSave(s, second.seq, { menuDesign: newer }, true).state;
  const last = settleThemeSave(s, first.seq, { menuDesign: CREAM }, true);
  assert.deepEqual(last.ui?.menuDesign, newer);
});

// ── Draft rebase when the applied values change (undo of Apply, refetch) ──

test('rebaseThemeDraft: a clean draft becomes the new applied values', () => {
  const before: ThemeValues = { ...start, menuLogoUrl: 'L1' };
  const applied: ThemeValues = { ...start, menuLogoUrl: 'L0' };
  assert.equal(rebaseThemeDraft(before, applied, { ...before }), applied);
});

test('rebaseThemeDraft: undo of Apply wins on the keys the owner did not touch again', () => {
  const before: ThemeValues = { ...start, menuLogoUrl: 'L1' };
  const applied: ThemeValues = { ...start, menuLogoUrl: 'L0' };
  const draft: ThemeValues = { ...before, menuAccentColor: '#E85A4F' };
  const next = rebaseThemeDraft(before, applied, draft);
  assert.equal(next.menuLogoUrl, 'L0', 'the undone logo is not kept in the draft');
  assert.equal(next.menuAccentColor, '#E85A4F', 'the new accent stays');
  assert.deepEqual(themeDiff(applied, next), { menuAccentColor: '#E85A4F' }, 'the next Uygula sends only the accent');
});

test('rebaseThemeDraft: an edited design keeps the edit; the untouched cover follows the undo', () => {
  const before: ThemeValues = { ...start, menuDesign: CREAM, menuCoverUrl: 'C1' };
  const applied: ThemeValues = { ...start, menuCoverUrl: null };
  const draft = withTagline(before, 'Taze');
  const next = rebaseThemeDraft(before, applied, draft);
  assert.equal(next.menuDesign?.tagline, 'Taze');
  assert.equal(next.menuDesign?.options?.paper, 'cream');
  assert.equal(next.menuCoverUrl, null);
});

test('rebaseThemeDraft: equal canonical values count as untouched; no change keeps the same object', () => {
  const before: ThemeValues = { ...start, menuAccentColor: '#C6F24E' };
  const applied: ThemeValues = { ...start, menuAccentColor: '#C6F24E', menuLogoUrl: 'L2' };
  const draft: ThemeValues = { ...start, menuAccentColor: '#c6f24e', menuLogoUrl: 'L9' };
  const next = rebaseThemeDraft(before, applied, draft);
  assert.equal(next.menuAccentColor, '#C6F24E', 'lower-case is the same colour: follows applied');
  assert.equal(next.menuLogoUrl, 'L9');
  const same: ThemeValues = { ...start, menuLogoUrl: 'L9' };
  assert.equal(rebaseThemeDraft(start, { ...start }, same), same);
});
