import { test } from 'node:test';
import assert from 'node:assert/strict';
import { panelOpensAfterMove } from '../src/lib/free-tier-server';

test('free plan move: the panel opens when moved, already moved, or paid meanwhile', () => {
  assert.equal(panelOpensAfterMove('moved'), true);
  assert.equal(panelOpensAfterMove('already_free'), true, 'a concurrent request moved the owner first');
  assert.equal(panelOpensAfterMove('not_lapsed'), true, 'a payment settled meanwhile');
  assert.equal(panelOpensAfterMove('too_many_businesses'), false);
  assert.equal(panelOpensAfterMove('ineligible'), false);
});
