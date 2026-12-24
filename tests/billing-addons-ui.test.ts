import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_ADDONS, readSummaryAddons } from '../src/components/dashboard/billing/billing-addons';

/** Modules an earlier buyer still pays for, in the owner billing card (CLAUDE.md §15.2). */

test('readSummaryAddons keeps known keys and safe links of modules the owner has', () => {
  const addons = readSummaryAddons({
    active: ['loyalty', 'nope'],
    removeHrefs: { loyalty: '/api/billing/paynkolay/checkout?planId=p', pulseAi: '/z', menu: 'javascript:alert(1)' },
  });
  assert.deepEqual(addons, { active: ['loyalty'], removeHrefs: { loyalty: '/api/billing/paynkolay/checkout?planId=p' } });
  assert.deepEqual(readSummaryAddons({ active: ['menu'], removeHrefs: { menu: 'https://evil.example/' } }).removeHrefs, {});
});

test('readSummaryAddons: no block means no add-ons', () => {
  for (const value of [undefined, null, 'x', { active: 'loyalty' }]) assert.deepEqual(readSummaryAddons(value), EMPTY_ADDONS);
});
