import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextFromSearchParams, readNextParam, safeNextPath, withNext } from '../src/lib/safe-next';

test('accepts same-origin paths', () => {
  assert.equal(safeNextPath('/tr/dashboard'), '/tr/dashboard');
  assert.equal(
    safeNextPath('/api/billing/paynkolay/checkout?planId=p1&cycle=yearly&locale=tr'),
    '/api/billing/paynkolay/checkout?planId=p1&cycle=yearly&locale=tr',
  );
  assert.equal(safeNextPath('  /tr/pricing  '), '/tr/pricing');
});

test('rejects other origins, schemes and tricks', () => {
  for (const bad of [
    'https://evil.com',
    'http://evil.com/tr/dashboard',
    'javascript:alert(1)',
    'tr/dashboard',
    '//evil.com',
    '/\\evil.com',
    '/./\\evil.com',
    '/tr\\dashboard',
    '/tr/\u0000dashboard',
    '/tr/\ndashboard',
    '',
    '   ',
    `/${'a'.repeat(3000)}`,
  ]) {
    assert.equal(safeNextPath(bad), null, bad);
  }
  assert.equal(safeNextPath(null), null);
  assert.equal(safeNextPath(undefined), null);
  assert.equal(safeNextPath(42), null);
});

test('next wins over redirect; unsafe next falls back to redirect', () => {
  const params = (q: string) => new URLSearchParams(q);
  assert.equal(readNextParam(params('next=/tr/qr&redirect=/tr/pricing')), '/tr/qr');
  assert.equal(readNextParam(params('redirect=/tr/pricing')), '/tr/pricing');
  assert.equal(readNextParam(params('next=//evil.com&redirect=/tr/pricing')), '/tr/pricing');
  assert.equal(readNextParam(params('next=https://evil.com')), null);
  assert.equal(readNextParam(null), null);
});

test('server searchParams record', () => {
  assert.equal(nextFromSearchParams({ next: '/tr/qr' }), '/tr/qr');
  assert.equal(nextFromSearchParams({ next: ['/tr/qr', '/x'] }), '/tr/qr');
  assert.equal(nextFromSearchParams({ redirect: '/tr/pricing' }), '/tr/pricing');
  assert.equal(nextFromSearchParams({ next: '//evil.com' }), null);
  assert.equal(nextFromSearchParams(undefined), null);
});

test('withNext adds an encoded next only when it is safe', () => {
  assert.equal(withNext('/tr/auth/login', null), '/tr/auth/login');
  assert.equal(withNext('/tr/auth/login', '//evil.com'), '/tr/auth/login');
  assert.equal(
    withNext('/tr/auth/login', '/api/billing/paynkolay/checkout?planId=p1&cycle=monthly'),
    '/tr/auth/login?next=%2Fapi%2Fbilling%2Fpaynkolay%2Fcheckout%3FplanId%3Dp1%26cycle%3Dmonthly',
  );
  assert.equal(withNext('/tr/auth/register?email=a%40b.co', '/tr/qr'), '/tr/auth/register?email=a%40b.co&next=%2Ftr%2Fqr');
});
