import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renewalDaysLeft } from '../src/lib/billing/owner-plan-view';

describe('renewalDaysLeft', () => {
  const tz = 'Europe/Istanbul';
  const now = new Date('2026-12-01T09:00:00Z'); // 12:00 in Istanbul
  const paid = (renewsAt: string) => ({ source: 'paynkolay', status: 'active', renewsAt });

  it('counts calendar days in the display time zone', () => {
    assert.equal(renewalDaysLeft(paid('2026-12-01T20:00:00Z'), now, 7, tz), 0, 'ends tonight');
    assert.equal(renewalDaysLeft(paid('2026-12-01T22:30:00Z'), now, 7, tz), 1, '01:30 next day in Istanbul');
    assert.equal(renewalDaysLeft(paid('2026-12-04T09:00:00Z'), now, 7, tz), 3);
    assert.equal(renewalDaysLeft(paid('2026-12-08T09:00:00Z'), now, 7, tz), 7);
    assert.equal(renewalDaysLeft(paid('2026-12-09T09:00:00Z'), now, 7, tz), null, 'outside the window');
  });

  it('only reminds active PayNKolay periods that have not ended', () => {
    assert.equal(renewalDaysLeft(paid('2026-11-30T09:00:00Z'), now, 7, tz), null);
    assert.equal(renewalDaysLeft({ source: 'manual', status: 'active', renewsAt: '2026-12-03T09:00:00Z' }, now, 7, tz), null);
    assert.equal(renewalDaysLeft({ source: 'paynkolay', status: 'past_due', renewsAt: '2026-12-03T09:00:00Z' }, now, 7, tz), null);
    assert.equal(renewalDaysLeft({ source: 'paynkolay', status: 'active', renewsAt: null }, now, 7, tz), null);
    assert.equal(renewalDaysLeft(paid('not a date'), now, 7, tz), null);
  });
});
