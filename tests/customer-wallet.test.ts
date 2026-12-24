/**
 * The customer's wallet (/hesap, CLAUDE.md §61): which scanned addresses
 * count, which cards the phone knows, and that both languages have the same
 * texts.
 */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNT_COPY } from '../src/app/hesap/account-copy';
import { forgetPhoneCards, loadPhoneCards, phoneCardTokens } from '../src/app/hesap/phone-cards';
import { readLoyaltyAddress } from '../src/lib/loyalty-address';

const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWx12_-abcd';
const OTHER = 'ZzCdEfGhIjKlMnOpQrStUvWx12_-abcd';

test('only loyalty addresses of our own site count, and only their path is used', () => {
  const read = (value: string) => readLoyaltyAddress(value, 'localhost:3000');
  assert.deepEqual(read('https://www.buaze.com/l/kafe-lale?utm=x#y'), { slug: 'kafe-lale', token: null, href: '/l/kafe-lale?source=qr' });
  assert.deepEqual(read(` buaze.com/l/kafe-lale/k/${TOKEN}?new=1 `), { slug: 'kafe-lale', token: TOKEN, href: `/l/kafe-lale/k/${TOKEN}` });
  assert.equal(read('http://localhost:3000/l/kafe-lale')?.slug, 'kafe-lale');
  for (const bad of [
    'https://evil.com/l/kafe-lale',
    'https://buaze.com.evil.com/l/kafe-lale',
    'https://www.buaze.com@evil.com/l/kafe-lale',
    'https://www.buaze.com/r/kafe-lale',
    'https://www.buaze.com/l/kafe-lale/kosullar',
    'https://www.buaze.com/l/kafe-lale/k/kisa',
    'javascript:alert(1)',
    'WIFI:S:Kafe;;',
    TOKEN,
    '',
  ]) {
    assert.equal(read(bad), null, bad);
  }
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete (globalThis as { window?: unknown }).window;
});

function phoneWith(entries: Record<string, string>) {
  // Object.keys() of a Storage gives its keys, as in a browser.
  const storage = Object.create(
    {
      getItem: (key: string) => entries[key] ?? null,
      removeItem: (key: string) => {
        delete entries[key];
        delete storage[key];
      },
    },
    Object.getOwnPropertyDescriptors({ ...entries }),
  );
  (globalThis as { window?: unknown }).window = { localStorage: storage };
}

test('the cards of a phone: read from what the card pages left, a deleted one is forgotten, no signal is not deleted', async () => {
  phoneWith({
    'buaze:loyalty-card:kafe': `/l/kafe/k/${TOKEN}?new=1`,
    'buaze:loyalty-card:firin': `/l/firin/k/${OTHER}`,
    'buaze:loyalty-card:bozuk': '/l/bozuk',
    'buaze:sound': 'off',
  });
  assert.deepEqual(phoneCardTokens(), [TOKEN, OTHER]);

  globalThis.fetch = async () => {
    throw new TypeError('no signal');
  };
  assert.deepEqual(await loadPhoneCards(), { cards: [], complete: false });
  assert.equal(phoneCardTokens().length, 2);

  globalThis.fetch = async (input) => (String(input).includes(TOKEN) ? Response.json({ card: { id: 'a' } }) : new Response(null, { status: 404 }));
  assert.deepEqual(await loadPhoneCards(), { cards: [{ id: 'a' }], complete: true });
  assert.deepEqual(phoneCardTokens(), [TOKEN]);

  forgetPhoneCards([TOKEN]);
  assert.deepEqual(phoneCardTokens(), []);
});

test('blocked storage means no cards, not an error', () => {
  (globalThis as { window?: unknown }).window = {
    get localStorage() {
      throw new Error('denied');
    },
  };
  assert.deepEqual(phoneCardTokens(), []);
  forgetPhoneCards([TOKEN]);
});

test('both languages have the same texts, and none is empty or keeps a middle dot', () => {
  const { tr, en } = ACCOUNT_COPY;
  assert.deepEqual(Object.keys(en).sort(), Object.keys(tr).sort());
  assert.deepEqual(Object.keys(en.errors).sort(), Object.keys(tr.errors).sort());
  for (const copy of [tr, en]) {
    for (const [key, value] of Object.entries(copy)) {
      if (typeof value !== 'string') continue;
      assert.ok(value.trim(), key);
      assert.doesNotMatch(value, /·|—/, key);
    }
  }
});
