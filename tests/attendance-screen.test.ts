import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { NextResponse } from 'next/server';
import { newDoorKey, screenCookieName, screenCookiePath } from '../src/lib/attendance-door';
import { QUIET_MS, RETRY_MS, startScreenLoop, type ScreenState } from '../src/app/mesai/[slug]/ekran/screen-loop';
import { findStaffAtScreen, whereKeyIs } from '../src/app/mesai/[slug]/ekran/screen-door';
import { findByNumber } from '../src/app/mesai/_lib/find-by-number';
import { doorCopy } from '../src/app/mesai/_lib/copy';
import { send } from '../src/app/mesai/_lib/send';

/** The tablet at the door (CLAUDE.md §68): it hangs there for months and has to come back by itself. */

const START = Date.parse('2026-12-23T06:00:00Z');
const OFFLINE: ScreenState = { kind: 'offline' };
const code = (name: string, leftMs = 30_000): ScreenState => ({ kind: 'code', code: name, leftMs });
/** Lets the promises run that a timer or an answer has set free. */
const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('what the tablet shows', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }));
  afterEach(() => mock.timers.reset());

  /** A loop whose requests are answered by hand. */
  function open(first: ScreenState = code('first'), firstMs = first.kind === 'code' ? first.leftMs + 150 : 0) {
    const shown: ScreenState[] = [];
    const requests: { signal: AbortSignal; answer: (state: ScreenState) => Promise<void> }[] = [];
    const loop = startScreenLoop({
      first,
      firstMs,
      show: (state) => shown.push(state),
      ask: (signal) =>
        new Promise((resolve) => {
          requests.push({
            signal,
            answer: async (state) => {
              resolve(state);
              await settle();
            },
          });
        }),
    });
    const last = () => shown.at(-1);
    return { loop, shown, requests, last };
  }

  it('asks once per code, however often it is woken up', async () => {
    const { loop, requests, last } = open();
    for (let i = 0; i < 6; i += 1) loop.wake();
    assert.equal(requests.filter((r) => !r.signal.aborted).length, 1, 'only the newest request counts');
    for (const [i, request] of requests.entries()) await request.answer(code(`c${i}`));
    assert.deepEqual(last(), code('c5'));
    const before = requests.length;
    mock.timers.tick(30_150);
    await settle();
    assert.equal(requests.length, before + 1, 'one timer');
  });

  it('takes the code off when there is no answer and tries again soon', async () => {
    const { requests, last } = open();
    mock.timers.tick(30_150);
    await requests[0].answer(OFFLINE);
    assert.deepEqual(last(), OFFLINE);
    mock.timers.tick(RETRY_MS);
    assert.equal(requests.length, 2);
    await requests[1].answer(code('back'));
    assert.deepEqual(last(), code('back'));
  });

  it('never shows the code from before a sleep', async () => {
    const { loop, requests, last } = open();
    // Asleep: time passes, no timer runs.
    mock.timers.setTime(START + 8 * 3_600_000);
    loop.wake();
    assert.deepEqual(last(), OFFLINE, 'gone before the answer is there');
    // Asleep again while the answer was on its way.
    mock.timers.setTime(START + 16 * 3_600_000);
    await requests.at(-1)!.answer(code('old'));
    assert.deepEqual(last(), OFFLINE);
  });

  it('comes back by itself after the scans were stopped', async () => {
    const { requests, shown, last } = open();
    mock.timers.tick(30_150);
    await requests[0].answer({ kind: 'closed' });
    assert.deepEqual(last(), { kind: 'closed' });
    mock.timers.tick(QUIET_MS);
    await requests[1].answer(OFFLINE);
    assert.deepEqual(last(), { kind: 'closed' }, 'a dropped connection does not change what is known');
    mock.timers.tick(QUIET_MS);
    await requests[2].answer(code('open again'));
    assert.deepEqual(last(), code('open again'));
    assert.equal(shown.length, 2);
  });

  it('asks at once when it was opened closed, and stops with the page', async () => {
    const { loop, requests } = open({ kind: 'closed' });
    mock.timers.tick(0);
    assert.equal(requests.length, 1);
    loop.stop();
    await requests[0].answer(code('late'));
    mock.timers.tick(QUIET_MS * 3);
    assert.equal(requests.length, 1);
  });
});

describe('the key of the tablet', () => {
  it('is taken from the cookie or from the request, and only the current one', () => {
    const key = newDoorKey();
    const old = newDoorKey();
    assert.equal(whereKeyIs(key, key, undefined), 'cookie');
    assert.equal(whereKeyIs(key, undefined, key), 'sent', 'a browser that keeps no cookies');
    assert.equal(whereKeyIs(key, old, key), 'sent', 'the renewed link opened on the same tablet');
    assert.equal(whereKeyIs(key, key, old), 'cookie', 'an old bookmark on a tablet that has the new key');
    assert.equal(whereKeyIs(key, old, undefined), null);
    assert.equal(whereKeyIs(key, undefined, undefined), null);
    assert.equal(whereKeyIs(key, '', 'x'), null);
  });

  it('stays with the pages of the tablet of one business', () => {
    assert.equal(screenCookiePath('ornek-kafe'), '/mesai/ornek-kafe/ekran');
    assert.notEqual(screenCookieName('ornek-kafe'), screenCookieName('ornek-kafe-moda'));
  });
});

describe('numbers typed on the tablet', () => {
  it('are counted together and stop after too many wrong ones', async () => {
    // Not even the shape of a number: nothing to look up, but a try all the same.
    const statuses: number[] = [];
    for (let i = 0; i < 20; i += 1) {
      const answer = await findStaffAtScreen('screen-test-business', '12');
      assert.ok(answer instanceof NextResponse);
      statuses.push(answer.status);
    }
    assert.deepEqual([statuses[0], statuses.at(-1)], [404, 429]);
    const elsewhere = await findStaffAtScreen('screen-test-other', '12');
    assert.ok(elsewhere instanceof NextResponse && elsewhere.status === 404, 'another business is not affected');
  });

  it('sent all at once they are answered one after the other', async () => {
    const limit = [{ key: 'burst-test', max: 10, windowMs: 60_000, blockMs: 60_000 }];
    const burst = (business: string) => Promise.all(Array.from({ length: 40 }, () => findByNumber(business, 'x', limit)));
    const answers = await burst('burst-a');
    assert.deepEqual(
      ['WRONG_CODE', 'TOO_MANY_TRIES'].map((kind) => answers.filter((answer) => answer === kind).length),
      [11, 29],
      'ten and the one that was too many, not all forty',
    );
    assert.equal(answers.indexOf('TOO_MANY_TRIES'), 11);
    assert.equal(await findByNumber('burst-a', 'x', [{ ...limit[0], key: 'burst-other' }]), 'WRONG_CODE', 'another address is not stopped by it');
  });

  it('the tablet says a minute, the phone ten: that is how long each is stopped', () => {
    for (const locale of ['tr', 'en'] as const) {
      const t = doorCopy(locale);
      assert.doesNotMatch(t.screenErrors.TOO_MANY_TRIES, /10/);
      assert.match(t.errors.TOO_MANY_TRIES, /10/);
    }
  });
});

describe('a request from the staff pages', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });
  const answering = (body: string, status = 200) => {
    globalThis.fetch = async () => new Response(body, { status });
  };

  it('ends when the network says nothing', async () => {
    globalThis.fetch = (_url, init) =>
      new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
    assert.deepEqual(await send('/x', {}, { limitMs: 20 }), { ok: false, code: 'OFFLINE', data: {} });
  });

  it('believes only our own answers', async () => {
    answering('{"code":"abc"}');
    assert.deepEqual(await send('/x', {}), { ok: true, data: { code: 'abc' } });
    answering('<html>Wi-Fi sign-in</html>');
    assert.deepEqual(await send('/x', {}), { ok: false, code: 'DEFAULT', data: {} });
    answering('404 page not found', 404);
    assert.deepEqual(await send('/x', {}), { ok: false, code: 'DEFAULT', data: {} });
    answering('{"code":"CLOSED"}', 403);
    assert.deepEqual(await send('/x', {}), { ok: false, code: 'CLOSED', data: { code: 'CLOSED' } });
  });
});
