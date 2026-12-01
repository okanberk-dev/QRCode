import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { lostModulesLine, planFit, renewalDaysLeft, type WorkspaceUsage } from '../src/lib/billing/owner-plan-view';

const usage: WorkspaceUsage = { businessCount: 2, loyaltyMembers: 124, publishedMenus: 1, activeSurveys: 2 };
const starter = { moduleKeys: ['externalPlatforms', 'menu'], maxBusinesses: 1 };
const growth = { moduleKeys: ['externalPlatforms', 'menu', 'pulseAi', 'aiAnalytics', 'surveys', 'loyalty'], maxBusinesses: 3 };

describe('planFit', () => {
  it('blocks a plan smaller than the business count', () => {
    assert.equal(planFit(starter, usage).tooSmall, true);
    assert.equal(planFit(growth, usage).tooSmall, false);
    assert.equal(planFit({ moduleKeys: [], maxBusinesses: null }, { ...usage, businessCount: 40 }).tooSmall, false);
  });

  it('names the modules in use that the plan turns off, in a fixed order', () => {
    assert.deepEqual(planFit(starter, usage).lostModules, [
      { key: 'loyalty', count: 124 },
      { key: 'surveys', count: 2 },
    ]);
    assert.deepEqual(planFit(growth, usage).lostModules, []);
  });

  it('ignores modules not in use and plans that do not manage modules', () => {
    assert.deepEqual(planFit(starter, { businessCount: 1, loyaltyMembers: 0, publishedMenus: 0, activeSurveys: 0 }).lostModules, []);
    assert.deepEqual(planFit({ moduleKeys: [], maxBusinesses: null }, usage).lostModules, []);
  });

  it('is neutral without usage', () => {
    assert.deepEqual(planFit(starter, null), { tooSmall: false, lostModules: [] });
  });
});

describe('lostModulesLine', () => {
  it('writes the impact line in both languages', () => {
    const lost = planFit(starter, usage).lostModules;
    assert.equal(lostModulesLine(lost, 'tr'), 'Bu pakette kapanır: Sadakat kartı (124 üye), Anketler (2 yayında)');
    assert.equal(lostModulesLine(lost, 'en'), 'Turns off on this plan: Loyalty card (124 members), Surveys (2 live)');
    assert.equal(lostModulesLine([{ key: 'loyalty', count: 1 }], 'en'), 'Turns off on this plan: Loyalty card (1 member)');
    assert.equal(lostModulesLine([{ key: 'loyalty', count: 1200 }], 'tr'), 'Bu pakette kapanır: Sadakat kartı (1.200 üye)');
    assert.equal(lostModulesLine([], 'tr'), '');
  });
});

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
