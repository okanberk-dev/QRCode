import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MODULE_SWITCH_SELECT,
  PLAN_MODULES,
  businessesInUse,
  moduleSwitchCounts,
  modulesOnInUse,
} from '../src/lib/plan-modules-catalog';
import { moduleSource } from '../src/lib/module-overview';

/** Module switches as the panel, the billing card and the mails read them (CLAUDE.md §15.2). */

const off = Object.fromEntries(PLAN_MODULES.map((m) => [m.field, false]));

test('the switch select covers every module', () => {
  assert.deepEqual(Object.keys(MODULE_SWITCH_SELECT).sort(), PLAN_MODULES.map((m) => m.field).sort());
});

test('paused businesses do not count, unless every business is paused', () => {
  const active = { ...off, isActive: true, menuEnabled: false };
  const paused = { ...off, isActive: false, menuEnabled: true };
  assert.deepEqual(businessesInUse([active, paused]), [active]);
  assert.deepEqual(modulesOnInUse([active, paused]), []);
  assert.deepEqual(modulesOnInUse([paused]), ['menu']);
  assert.deepEqual(businessesInUse([]), []);
});

test('per module counts and the "on somewhere" list', () => {
  const a = { ...off, isActive: true, menuEnabled: true, loyaltyEnabled: true };
  const b = { ...off, isActive: true, menuEnabled: true };
  assert.deepEqual(moduleSwitchCounts([a, b]), { menu: 2, loyalty: 1 });
  assert.deepEqual(modulesOnInUse([a, b]), ['menu', 'loyalty']);
});

test('admin source of a module row', () => {
  assert.equal(moduleSource({ status: 'included' }), 'plan');
  assert.equal(moduleSource({ status: 'addon' }), 'addon');
  assert.equal(moduleSource({ status: 'trial' }), 'trial');
  assert.equal(moduleSource({ status: 'switched_off', offFrom: 'included' }), 'plan');
  assert.equal(moduleSource({ status: 'active' }), 'none');
  assert.equal(moduleSource({ status: 'locked' }), 'none');
});
