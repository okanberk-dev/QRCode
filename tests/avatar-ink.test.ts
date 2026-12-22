import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarInk, hexLuminance } from '../src/lib/avatar-ink';

test('avatarInk: white on saturated and dark brand colours', () => {
  for (const c of ['#1a73e8', '#FA0050', '#5D3EBC', '#111110', '#000', '#0B6E4F']) assert.equal(avatarInk(c), '#FFFFFF', c);
});

test('avatarInk: ink on light brand colours', () => {
  for (const c of ['#C6F24E', '#FFFFFF', '#FFCC00', '#34E0A1', '#EEE']) assert.equal(avatarInk(c), '#111110', c);
});

test('avatarInk: unusable value falls back to white (ink fill)', () => {
  for (const c of [null, undefined, '', 'blue', '#12', '#zzzzzz']) assert.equal(avatarInk(c), '#FFFFFF');
  assert.equal(hexLuminance('nope'), null);
});
