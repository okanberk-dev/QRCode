// Google review link helpers shared by the free profile check and the free
// QR generator (src/lib/google-review-link.ts), plus the guards of the public
// profile check routes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import {
  QR_PREFILL_NAME_MAX,
  googleReviewLinkFor,
  isReviewLinkPlaceId,
  qrGeneratorReviewHref,
  readQrPrefill,
} from '../src/lib/google-review-link';
import { isValidPlacesApiId } from '../src/lib/google-places';
import {
  PROFILE_CHECK_IP_BURST,
  guardProfileCheckRequest,
} from '../src/lib/google-profile-check-server';

const ID = 'ChIJN1t_tDeuEmsRUsoyG83frY4';

test('the place ID check matches google-places.ts', () => {
  const samples = [
    ID,
    'GhIJQWDl0CIeQUARxks3icF8U8A',
    'EhpNb2RhIENhZC4sIEthZMSxa8O2eSwgxLBzdGFuYnVs',
    'EiQx',
    'ChIJ',
    'XXXXN1t_tDeuEmsRUsoyG83frY4',
    'ChIJ N1t_tDeuEmsRUsoyG83frY4',
    'ChIJN1t_tDeuEmsRUsoyG83frY4/../x',
    '',
    `ChIJ${'a'.repeat(600)}`,
  ];
  for (const sample of samples) {
    assert.equal(isReviewLinkPlaceId(sample), isValidPlacesApiId(sample), sample);
  }
  assert.equal(isReviewLinkPlaceId(42), false);
  assert.equal(isReviewLinkPlaceId(null), false);
});

test('googleReviewLinkFor builds the write-review page for a valid ID only', () => {
  assert.equal(googleReviewLinkFor(ID), `https://search.google.com/local/writereview?placeid=${ID}`);
  assert.equal(googleReviewLinkFor('https://evil.example/x'), null);
  assert.equal(googleReviewLinkFor('short'), null);
  assert.equal(googleReviewLinkFor(undefined), null);
});

test('qrGeneratorReviewHref carries only the ID and a cleaned name', () => {
  assert.equal(qrGeneratorReviewHref('tr', ID, null), `/tr/solutions/qr-generator?review=${ID}`);
  const href = qrGeneratorReviewHref('en', ID, '  Moda‮  Kahvecisi ​ ');
  const url = new URL(href, 'https://www.buaze.com');
  assert.equal(url.pathname, '/en/solutions/qr-generator');
  assert.equal(url.searchParams.get('review'), ID);
  assert.equal(url.searchParams.get('name'), 'Moda Kahvecisi');
  const long = new URL(qrGeneratorReviewHref('tr', ID, 'A'.repeat(200)), 'https://x.y').searchParams.get('name');
  assert.equal(long?.length, QR_PREFILL_NAME_MAX);
});

test('readQrPrefill accepts a Place ID and never a URL', () => {
  assert.deepEqual(readQrPrefill(`?review=${ID}&name=Moda%20Kahvecisi`), {
    url: `https://search.google.com/local/writereview?placeid=${ID}`,
    name: 'Moda Kahvecisi',
  });
  assert.deepEqual(readQrPrefill(`review=${ID}`), {
    url: `https://search.google.com/local/writereview?placeid=${ID}`,
    name: '',
  });
  assert.equal(readQrPrefill('?url=https%3A%2F%2Fevil.example'), null);
  assert.equal(readQrPrefill('?review=https%3A%2F%2Fevil.example'), null);
  assert.equal(readQrPrefill('?review=ChIJ'), null);
  assert.equal(readQrPrefill(''), null);
});

test('the QR generator reads the prefill through readQrPrefill only', () => {
  const src = readFileSync(new URL('../src/components/marketing/QRGeneratorForm.tsx', import.meta.url), 'utf8');
  assert.match(src, /readQrPrefill\(window\.location\.search\)/);
  assert.doesNotMatch(src, /get\(['"]url['"]\)/);
});

function request(headers: Record<string, string>): NextRequest {
  return new NextRequest('https://www.buaze.com/api/public/google-profile/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: '{}',
  });
}

test('the public guard refuses cross-site requests', async () => {
  const res = await guardProfileCheckRequest(
    request({ 'sec-fetch-site': 'cross-site', 'x-forwarded-for': '203.0.113.10' }),
    'search',
    null,
    'en',
  );
  assert.ok(res);
  assert.equal(res.status, 403);
  const body = (await res.json()) as { code: string };
  assert.equal(body.code, 'FORBIDDEN');
});

test('the public guard limits one IP and keeps search and check apart', async () => {
  const ip = '203.0.113.77';
  for (let i = 0; i < PROFILE_CHECK_IP_BURST.max; i += 1) {
    const res = await guardProfileCheckRequest(
      request({ 'sec-fetch-site': 'same-origin', 'x-forwarded-for': ip }),
      'search',
      null,
      'tr',
    );
    assert.equal(res, null, `request ${i + 1} should pass`);
  }
  const limited = await guardProfileCheckRequest(
    request({ 'sec-fetch-site': 'same-origin', 'x-forwarded-for': ip }),
    'search',
    null,
    'tr',
  );
  assert.ok(limited);
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  assert.equal(limited.headers.get('cache-control'), 'private, no-store');

  const other = await guardProfileCheckRequest(
    request({ 'sec-fetch-site': 'same-origin', 'x-forwarded-for': ip }),
    'check',
    null,
    'tr',
  );
  assert.equal(other, null);
});
