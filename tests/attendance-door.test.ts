import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import {
  DOOR_PASS_MS,
  SCREEN_CODE_WINDOW_MS,
  currentScreenCode,
  doorPassLeft,
  isDoorKey,
  isDoorPass,
  isScreenCode,
  issueDoorPass,
  newDoorKey,
  newPhoneToken,
  phoneCookieName,
  phoneCookiePath,
  phoneTokenHash,
  readPhoneToken,
  sameSecret,
} from '../src/lib/attendance-door';

/** The door's secrets (CLAUDE.md §68): what a photo or an open page is worth. */

const NOW = new Date(Math.floor(Date.parse('2026-12-22T06:00:00Z') / SCREEN_CODE_WINDOW_MS) * SCREEN_CODE_WINDOW_MS);
const after = (ms: number) => new Date(NOW.getTime() + ms);

before(() => {
  process.env.JWT_SECRET ??= 'test-secret-for-attendance-door';
});

describe('printed code', () => {
  it('is long, random and compared in constant time', () => {
    const a = newDoorKey();
    assert.ok(isDoorKey(a));
    assert.notEqual(a, newDoorKey());
    assert.ok(!isDoorKey(`${a}x`) && !isDoorKey('') && !isDoorKey(undefined));
    assert.ok(sameSecret(a, a) && !sameSecret(a, newDoorKey()) && !sameSecret(a, a.slice(1)));
  });
});

describe('code on the door screen', () => {
  const key = newDoorKey();

  it('works now and for one more window, then a photo of it is useless', () => {
    const { code, changesAt } = currentScreenCode('r1', key, NOW);
    assert.equal(changesAt, NOW.getTime() + SCREEN_CODE_WINDOW_MS);
    assert.ok(isScreenCode('r1', key, code, NOW));
    assert.ok(isScreenCode('r1', key, code, after(SCREEN_CODE_WINDOW_MS + 5_000)));
    assert.ok(!isScreenCode('r1', key, code, after(2 * SCREEN_CODE_WINDOW_MS)));
    assert.ok(!isScreenCode('r1', key, code, after(-1)), 'a code is never valid before it was shown');
  });

  it('belongs to one business and one screen key', () => {
    const { code } = currentScreenCode('r1', key, NOW);
    assert.ok(!isScreenCode('r2', key, code, NOW));
    assert.ok(!isScreenCode('r1', newDoorKey(), code, NOW));
    assert.ok(!isScreenCode('r1', key, null, NOW) && !isScreenCode('r1', key, 'x', NOW));
  });
});

describe('door pass', () => {
  it('lasts five minutes, for one business', () => {
    const pass = issueDoorPass('r1', NOW);
    assert.ok(isDoorPass('r1', pass, NOW));
    assert.ok(isDoorPass('r1', pass, after(DOOR_PASS_MS - 1)));
    assert.ok(!isDoorPass('r1', pass, after(DOOR_PASS_MS)));
    assert.ok(!isDoorPass('r2', pass, NOW));
    assert.equal(doorPassLeft('r1', pass, after(60_000)), DOOR_PASS_MS - 60_000);
    assert.equal(doorPassLeft('r2', pass, NOW), 0);
  });

  it('cannot be stretched or made up', () => {
    const [, sig] = issueDoorPass('r1', NOW).split('.');
    const later = (NOW.getTime() + 60 * 60_000).toString(36);
    assert.ok(!isDoorPass('r1', `${later}.${sig}`, NOW));
    for (const bad of [null, '', 'a.b', `${later}.${'A'.repeat(32)}`]) assert.ok(!isDoorPass('r1', bad, NOW));
  });
});

describe('remembered phone', () => {
  it('keeps a hash on the server and the token in a cookie of these pages only', () => {
    const token = newPhoneToken();
    assert.equal(readPhoneToken(token), token);
    assert.equal(readPhoneToken('short'), null);
    assert.equal(readPhoneToken(undefined), null);
    assert.match(phoneTokenHash(token), /^[0-9a-f]{64}$/);
    assert.notEqual(phoneTokenHash(token), token);
    assert.equal(phoneCookieName('ornek-kafe'), 'bzm_ornek-kafe');
    assert.equal(phoneCookiePath('ornek-kafe'), '/mesai/ornek-kafe');
  });
});
