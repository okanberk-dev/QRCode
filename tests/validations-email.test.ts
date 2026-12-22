import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isValidEmail } from '../src/lib/validations';
import { randomId } from '../src/lib/random-id';

test('ordinary addresses pass, broken ones do not', () => {
  for (const ok of ['a@b.co', 'ayse.yilmaz+kafe@mail.ornek.com.tr', 'info@örnek.com']) assert.ok(isValidEmail(ok), ok);
  for (const bad of ['a@b', 'a b@c.co', 'a@@b.co', 'a@b..co', 'a@.co', 'a@b.', '@b.co']) assert.ok(!isValidEmail(bad), bad);
  assert.ok(isValidEmail(''), 'the field is optional');
});

test('a hostile address is refused at once', () => {
  const began = performance.now();
  assert.ok(!isValidEmail(`!@!.${'!.'.repeat(50_000)}`));
  assert.ok(performance.now() - began < 200);
});

test('ids are version 4, also without randomUUID', () => {
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(randomId(), v4);
  const original = crypto.randomUUID;
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const ids = new Set(Array.from({ length: 200 }, randomId));
    assert.equal(ids.size, 200);
    for (const id of ids) assert.match(id, v4);
  } finally {
    Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
  }
});
